import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notifyMany } from "@/lib/notify";
import { assertParticipantWritable, getSettings } from "@/server/gate";
import {
  activeOrderForUser,
  loadOrderBundle,
  snapshotFromRecords,
  syncRefundObligation,
} from "@/server/order-context";
import { isFinanciallyEligible } from "@/lib/domain/finance";
import type { User } from "@prisma/client";

export async function myOrder(user: User) {
  const current = await activeOrderForUser(user.id);
  const bundle = await loadOrderBundle(current.order.id);
  if (!bundle) throw Errors.notFound("سفارش");
  return { ...current, bundle };
}

export async function setItemQuantity(
  user: User,
  menuItemId: string,
  quantity: number,
  expectedVersion: number,
) {
  await assertParticipantWritable(user);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
    throw Errors.invalid("تعداد انتخاب‌شده نامعتبر است.");
  }

  const current = await activeOrderForUser(user.id);
  const participation = await prisma.participation.findUnique({ where: { userId: user.id } });
  if (participation?.attendance !== "ATTENDING" && user.role !== "ADMIN") {
    throw Errors.invalid("برای انتخاب غذا ابتدا باید حضور خود در شام را تأیید کنید.");
  }

  const item = await prisma.menuItem.findUnique({ where: { id: menuItemId } });
  if (!item) throw Errors.notFound("غذا");

  let wasFinalized = false;

  await prisma.$transaction(async (tx) => {
    const order = await tx.dinnerOrder.findUnique({ where: { id: current.order.id } });
    if (!order) throw Errors.notFound("سفارش");
    wasFinalized = Boolean(order.finalizedAt);

    const existing = await tx.orderItem.findUnique({
      where: { orderId_menuItemId: { orderId: order.id, menuItemId } },
    });

    // Allow reducing or removing an item that became unavailable/archived, block adding or increasing
    const isIncreasing = quantity > (existing?.quantity ?? 0);
    if (isIncreasing) {
      if (item.archivedAt || !item.published) {
        throw Errors.notFound("غذا");
      }
      if (!item.available) {
        throw Errors.invalid("این غذا در حال حاضر ناموجود است.");
      }
    }

    // Optimistic concurrency check executed atomically inside transaction
    const bumped = await tx.dinnerOrder.updateMany({
      where: { id: order.id, version: expectedVersion },
      data: {
        version: { increment: 1 },
        finalizedAt: null,
        finalizedById: null,
      },
    });
    if (bumped.count !== 1) {
      throw Errors.conflict("سفارش هم‌زمان توسط عضو دیگری تغییر کرد. لطفاً صفحه را تازه کنید.");
    }

    if (quantity === 0) {
      if (existing) await tx.orderItem.delete({ where: { id: existing.id } });
    } else if (existing) {
      await tx.orderItem.update({
        where: { id: existing.id },
        data: {
          quantity,
          addedById: user.id,
        },
      });
    } else {
      await tx.orderItem.create({
        data: {
          orderId: order.id,
          menuItemId,
          nameSnapshot: item.nameFa,
          unitPriceToman: item.priceToman,
          quantity,
          addedById: user.id,
        },
      });
    }
  });

  const bundle = await loadOrderBundle(current.order.id);
  if (bundle) {
    await syncRefundObligation(bundle.order, bundle.money.overpayment);
    const others = bundle.members.map((m) => m.userId).filter((id) => id !== user.id);
    if (others.length > 0) {
      await notifyMany(others, {
        title: wasFinalized ? "بازگشایی و ویرایش سفارش" : "به‌روزرسانی سفارش گروه",
        body: wasFinalized
          ? `${user.displayName} سفارش نهایی‌شده را ویرایش کرد. پس از بررسی دوباره نهایی کنید.`
          : `${user.displayName} اقلام سفارش مشترک را تغییر داد.`,
        href: "/order",
      });
    }
  }
  await audit({
    actorId: user.id,
    action: "order.set_item",
    entityType: "order",
    entityId: current.order.id,
    payload: { menuItemId, quantity, reopenedFromFinalized: wasFinalized },
  });
  return loadOrderBundle(current.order.id);
}

export async function finalizeOrder(user: User, expectedVersion: number) {
  await assertParticipantWritable(user);
  const settings = await getSettings();
  if (!settings.restaurantId) throw Errors.invalid("رستوران هنوز توسط برگزارکننده تنظیم نشده است.");

  const current = await activeOrderForUser(user.id);

  await prisma.$transaction(async (tx) => {
    const bundle = await loadOrderBundle(current.order.id, tx);
    if (!bundle) throw Errors.notFound("سفارش");

    if (current.kind === "GROUP") {
      const group = await tx.dinnerGroup.findUnique({ where: { id: current.groupId! } });
      if (!group || group.archivedAt) throw Errors.notFound("گروه");
      if (group.ownerId !== user.id && user.role !== "ADMIN") {
        throw Errors.forbidden();
      }
    }

    const attending = bundle.members.some((m) => m.attendance === "ATTENDING");
    if (!attending) throw Errors.invalid("بدون تأیید حضور نمی‌توان سفارش را نهایی کرد.");

    const hasItems = bundle.order.items.some((i) => i.quantity > 0);
    if (!hasItems) throw Errors.invalid("ابتدا حداقل یک غذا انتخاب کنید.");

    if (bundle.hasUnavailableItems) {
      const names = bundle.order.items
        .filter((i) => !i.menuItem.available || i.menuItem.archivedAt)
        .map((i) => i.nameSnapshot)
        .join("، ");
      throw Errors.invalid(`این موارد دیگر موجود نیستند و باید حذف شوند: ${names}`);
    }

    if (!isFinanciallyEligible(bundle.money, hasItems)) {
      throw Errors.invalid(
        "تا زمانی که مانده پرداخت اضافه کاملاً تأیید نشده، امکان نهایی‌کردن سفارش وجود ندارد.",
      );
    }

    const updated = await tx.dinnerOrder.updateMany({
      where: { id: bundle.order.id, version: expectedVersion },
      data: {
        finalizedAt: new Date(),
        finalizedById: user.id,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw Errors.conflict("سفارش هم‌زمان تغییر کرده است. صفحه را تازه کنید و دوباره نهایی کنید.");
    }
  });

  const bundle = await loadOrderBundle(current.order.id);
  await audit({
    actorId: user.id,
    action: "order.finalize",
    entityType: "order",
    entityId: current.order.id,
  });
  if (bundle) {
    await notifyMany(
      bundle.members.map((m) => m.userId).filter((id) => id !== user.id),
      {
        title: "سفارش نهایی شد",
        body: "سفارش شام گروه شما نهایی شد. تا قبل از پایان مهلت همچنان قابل ویرایش است.",
        href: "/order",
      },
    );
  }
  return bundle;
}

export async function adminCorrectItem(
  admin: User,
  orderId: string,
  menuItemId: string,
  quantity: number,
  note?: string,
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
    throw Errors.invalid("تعداد نامعتبر است.");
  }
  const item = await prisma.menuItem.findUnique({ where: { id: menuItemId } });
  if (!item) throw Errors.notFound("غذا");

  await prisma.$transaction(async (tx) => {
    const existing = await tx.orderItem.findUnique({
      where: { orderId_menuItemId: { orderId, menuItemId } },
    });
    if (quantity <= 0) {
      if (existing) await tx.orderItem.delete({ where: { id: existing.id } });
    } else if (existing) {
      await tx.orderItem.update({ where: { id: existing.id }, data: { quantity } });
    } else {
      await tx.orderItem.create({
        data: {
          orderId,
          menuItemId,
          nameSnapshot: item.nameFa,
          unitPriceToman: item.priceToman,
          quantity,
          addedById: admin.id,
        },
      });
    }
    await tx.dinnerOrder.update({
      where: { id: orderId },
      data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
    });
  });

  const bundle = await loadOrderBundle(orderId);
  if (bundle) {
    await syncRefundObligation(bundle.order, bundle.money.overpayment);
    await notifyMany(
      bundle.members.map((m) => m.userId),
      {
        title: "اصلاح سفارش توسط برگزارکننده",
        body: note?.trim() || "اقلام سفارش شما توسط برگزارکننده اصلاح شد.",
        href: "/order",
      },
    );
  }
  await audit({
    actorId: admin.id,
    action: "order.admin_correct",
    entityType: "order",
    entityId: orderId,
    payload: { menuItemId, quantity, note: note ?? null },
  });
}

export async function adminSetFinalized(
  admin: User,
  orderId: string,
  finalize: boolean,
  note?: string,
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const bundle = await loadOrderBundle(orderId);
  if (!bundle) throw Errors.notFound("سفارش");

  if (finalize) {
    const hasItems = bundle.order.items.some((i) => i.quantity > 0);
    if (!hasItems) throw Errors.invalid("سفارش خالی را نمی‌توان نهایی کرد.");
    if (bundle.money.outstandingPayment > 0) {
      throw Errors.invalid("این سفارش هنوز مانده پرداخت تأییدنشده دارد.");
    }
    await prisma.dinnerOrder.update({
      where: { id: orderId },
      data: { finalizedAt: new Date(), finalizedById: admin.id, version: { increment: 1 } },
    });
  } else {
    await prisma.dinnerOrder.update({
      where: { id: orderId },
      data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
    });
  }

  await notifyMany(
    bundle.members.map((m) => m.userId),
    {
      title: finalize ? "سفارش توسط برگزارکننده نهایی شد" : "بازگشایی سفارش توسط برگزارکننده",
      body:
        note?.trim() ||
        (finalize
          ? "سفارش شما پس از بررسی توسط برگزارکننده نهایی شد."
          : "سفارش شما توسط برگزارکننده برای ویرایش بازگشایی شد."),
      href: "/order",
    },
  );
  await audit({
    actorId: admin.id,
    action: finalize ? "order.admin_finalize" : "order.admin_reopen",
    entityType: "order",
    entityId: orderId,
    payload: { note: note ?? null },
  });
}

export { snapshotFromRecords };
