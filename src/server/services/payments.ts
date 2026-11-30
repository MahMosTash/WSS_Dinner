import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notifyMany } from "@/lib/notify";
import { assertParticipantWritable, getSettings } from "@/server/gate";
import { isPastDeadline } from "@/lib/domain/deadline";
import { storeReceipt } from "@/lib/receipts";
import { activeOrderForUser, loadOrderBundle, syncRefundObligation } from "@/server/order-context";
import { toman } from "@/lib/format";
import type { User } from "@prisma/client";

export async function submitPayment(user: User, declaredAmount: number, file: File) {
  await assertParticipantWritable(user);
  if (!Number.isInteger(declaredAmount) || declaredAmount <= 0 || declaredAmount > 500_000_000) {
    throw Errors.invalid("مبلغ اعلام‌شده باید عدد صحیح مثبت به تومان باشد.");
  }
  const current = await activeOrderForUser(user.id);
  const bundle = await loadOrderBundle(current.order.id);
  if (!bundle) throw Errors.notFound("سفارش");
  if (bundle.money.outstandingPayment <= 0) {
    throw Errors.invalid("در حال حاضر مانده پرداخت اضافه‌ای برای این سفارش وجود ندارد.");
  }

  const stored = await storeReceipt(file);

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        orderId: bundle.order.id,
        submitterId: user.id,
        declaredAmount,
        receiptPath: stored.relative,
        receiptMime: stored.mime,
        originalFilename: stored.originalFilename,
      },
    });
    await tx.dinnerOrder.update({
      where: { id: bundle.order.id },
      data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
    });
    return created;
  });

  await audit({
    actorId: user.id,
    action: "payment.submit",
    entityType: "payment",
    entityId: payment.id,
    payload: { orderId: bundle.order.id, declaredAmount },
  });

  const admins = await prisma.user.findMany({ where: { role: "ADMIN", accountStatus: "ACTIVE" } });
  await notifyMany(
    admins.map((a) => a.id),
    {
      title: "رسید پرداخت جدید",
      body: `${user.displayName} رسید پرداخت به مبلغ ${toman(declaredAmount)} ثبت کرد.`,
      href: "/admin/payments",
    },
  );
  return payment;
}

export async function reviewPayment(
  admin: User,
  paymentId: string,
  decision: { approve: true; verifiedAmount: number } | { approve: false; reason: string },
  now = new Date(),
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();

  const settings = await getSettings();

  const reviewed = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw Errors.notFound("پرداخت");
    if (payment.status !== "PENDING") throw Errors.conflict("این رسید قبلاً بررسی شده است.");

    const submittedBeforeDeadline = settings.orderingDeadlineAt
      ? payment.createdAt.getTime() < settings.orderingDeadlineAt.getTime()
      : true;
    const reviewedAfterDeadline = isPastDeadline(now, settings.orderingDeadlineAt);

    if (decision.approve) {
      if (!Number.isInteger(decision.verifiedAmount) || decision.verifiedAmount <= 0) {
        throw Errors.invalid("مبلغ تأییدشده باید عدد صحیح مثبت به تومان باشد.");
      }
      const postDeadlineFlag = submittedBeforeDeadline && reviewedAfterDeadline;
      const updated = await tx.payment.updateMany({
        where: { id: paymentId, status: "PENDING" },
        data: {
          status: "APPROVED",
          verifiedAmount: decision.verifiedAmount,
          reviewerId: admin.id,
          reviewedAt: now,
          postDeadlineFlag,
        },
      });
      if (updated.count !== 1) throw Errors.conflict("این رسید قبلاً بررسی شده است.");
      return { payment, postDeadlineFlag };
    } else {
      const reason = decision.reason.trim();
      if (reason.length < 3) throw Errors.invalid("لطفاً دلیل رد شدن رسید را مشخص کنید.");
      const updated = await tx.payment.updateMany({
        where: { id: paymentId, status: "PENDING" },
        data: {
          status: "REJECTED",
          rejectionReason: reason,
          reviewerId: admin.id,
          reviewedAt: now,
          verifiedAmount: null,
        },
      });
      if (updated.count !== 1) throw Errors.conflict("این رسید قبلاً بررسی شده است.");
      return { payment, postDeadlineFlag: false };
    }
  });

  const bundle = await loadOrderBundle(reviewed.payment.orderId);
  if (bundle) {
    await syncRefundObligation(bundle.order, bundle.money.overpayment);
    const recipients = Array.from(
      new Set([reviewed.payment.submitterId, ...bundle.members.map((m) => m.userId)]),
    );
    if (decision.approve) {
      await notifyMany(recipients, {
        title: "رسید پرداخت تأیید شد",
        body: reviewed.postDeadlineFlag
          ? `رسید به مبلغ ${toman(decision.verifiedAmount)} پس از پایان مهلت تأیید شد و در انتظار تعیین‌تکلیف نهایی توسط برگزارکننده است.`
          : `رسید به مبلغ ${toman(decision.verifiedAmount)} تأیید شد. در صورت تکمیل مانده، سفارش را نهایی کنید.`,
        href: "/order",
      });
    } else {
      await notifyMany(recipients, {
        title: "رسید پرداخت رد شد",
        body: `دلیل: ${decision.reason.trim()}`,
        href: "/order/pay",
      });
    }
  }

  await audit({
    actorId: admin.id,
    action: decision.approve ? "payment.approve" : "payment.reject",
    entityType: "payment",
    entityId: paymentId,
    payload: { ...decision, postDeadlineFlag: reviewed.postDeadlineFlag },
  });
}

export async function resolvePostDeadlinePayment(
  admin: User,
  paymentId: string,
  opts: { finalizeOrder: boolean; note?: string },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment) throw Errors.notFound("پرداخت");

  const bundle = await loadOrderBundle(payment.orderId);
  if (!bundle) throw Errors.notFound("سفارش");

  await prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: paymentId },
      data: { postDeadlineResolvedAt: new Date() },
    });
    if (opts.finalizeOrder) {
      const hasItems = bundle.order.items.some((i) => i.quantity > 0);
      if (!hasItems || bundle.money.outstandingPayment > 0) {
        throw Errors.invalid("سفارش هنوز شرایط مالی یا غذایی لازم برای نهایی‌شدن را ندارد.");
      }
      await tx.dinnerOrder.update({
        where: { id: payment.orderId },
        data: { finalizedAt: new Date(), finalizedById: admin.id, version: { increment: 1 } },
      });
    }
  });

  await notifyMany(
    bundle.members.map((m) => m.userId),
    {
      title: opts.finalizeOrder ? "تأیید نهایی سفارش پس از مهلت" : "رسیدگی به پرداخت پس از مهلت",
      body:
        opts.note?.trim() ||
        (opts.finalizeOrder
          ? "پرداخت شما بررسی و سفارش توسط برگزارکننده نهایی شد."
          : "وضعیت پرداخت پس از مهلت توسط برگزارکننده بررسی شد."),
      href: "/order",
    },
  );
  await audit({
    actorId: admin.id,
    action: "payment.post_deadline_resolve",
    entityType: "payment",
    entityId: paymentId,
    payload: { orderId: payment.orderId, finalized: opts.finalizeOrder, note: opts.note ?? null },
  });
}

export async function recordRefund(admin: User, orderId: string, amountToman: number, note?: string) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  if (!Number.isInteger(amountToman) || amountToman <= 0) {
    throw Errors.invalid("مبلغ بازپرداخت باید عدد صحیح مثبت به تومان باشد.");
  }
  const order = await prisma.dinnerOrder.findUnique({ where: { id: orderId } });
  if (!order) throw Errors.notFound("سفارش");

  await prisma.refund.create({
    data: {
      orderId,
      amountToman,
      kind: "RECORDED",
      note: note?.trim() || null,
      recordedById: admin.id,
    },
  });
  const bundle = await loadOrderBundle(orderId);
  if (bundle) {
    await syncRefundObligation(bundle.order, bundle.money.overpayment);
    await notifyMany(
      bundle.members.map((m) => m.userId),
      {
        title: "ثبت بازپرداخت اضافه‌وجه",
        body: `مبلغ ${toman(amountToman)} به عنوان بازپرداخت اضافه‌وجه برای سفارش شما ثبت شد.`,
        href: "/order",
      },
    );
  }
  await audit({
    actorId: admin.id,
    action: "refund.record",
    entityType: "order",
    entityId: orderId,
    payload: { amountToman, note: note ?? null },
  });
}

export async function listPaymentsForAdmin(statusFilter?: "PENDING" | "APPROVED" | "REJECTED" | "POST_DEADLINE") {
  const where =
    statusFilter === "POST_DEADLINE"
      ? { postDeadlineFlag: true, postDeadlineResolvedAt: null }
      : statusFilter
        ? { status: statusFilter }
        : {};
  const payments = await prisma.payment.findMany({
    where,
    include: {
      submitter: true,
      reviewer: true,
      order: { include: { user: true, group: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });
  const enriched = [];
  for (const p of payments) {
    const bundle = await loadOrderBundle(p.orderId);
    enriched.push({ payment: p, bundle });
  }
  return enriched;
}
