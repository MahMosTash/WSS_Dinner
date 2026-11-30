import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notifyMany } from "@/lib/notify";
import { destroyAllUserSessions, hashPassword } from "@/lib/auth";
import { generateReadablePassword, slugifyName, uniqueUsername } from "@/lib/domain/usernames";
import { getSettings } from "@/server/gate";
import { activeOrderForUser, loadOrderBundle, syncRefundObligation } from "@/server/order-context";
import { formatJalaliDateTime } from "@/lib/format";
import type { AccountStatus, Role, User } from "@prisma/client";

export async function updateEventSettings(
  admin: User,
  input: {
    title: string;
    eventAt: Date | null;
    location: string | null;
    restaurantId: string | null;
    defaultBudgetToman: number | null;
    groupSizeLimit: number | null;
    orderingDeadlineAt: Date | null;
    bankCardNumber: string | null;
    bankSheba: string | null;
    bankAccountHolder: string | null;
    bankName: string | null;
    announcement: string | null;
    orderingOpen: boolean;
  },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const title = input.title.trim();
  if (title.length < 2) throw Errors.invalid("عنوان رویداد را وارد کنید.");
  if (
    input.defaultBudgetToman != null &&
    (!Number.isInteger(input.defaultBudgetToman) || input.defaultBudgetToman < 0)
  ) {
    throw Errors.invalid("بودجه پیش‌فرض باید عدد صحیح نامنفی به تومان باشد.");
  }
  if (
    input.groupSizeLimit != null &&
    (!Number.isInteger(input.groupSizeLimit) || input.groupSizeLimit < 2)
  ) {
    throw Errors.invalid("حداکثر ظرفیت گروه باید حداقل ۲ نفر یا خالی (نامحدود) باشد.");
  }

  const prev = await getSettings();

  const updated = await prisma.eventSettings.update({
    where: { id: "default" },
    data: {
      title,
      eventAt: input.eventAt,
      location: input.location?.trim() || null,
      restaurantId: input.restaurantId || null,
      defaultBudgetToman: input.defaultBudgetToman,
      groupSizeLimit: input.groupSizeLimit,
      orderingDeadlineAt: input.orderingDeadlineAt,
      bankCardNumber: input.bankCardNumber?.trim() || null,
      bankSheba: input.bankSheba?.trim() || null,
      bankAccountHolder: input.bankAccountHolder?.trim() || null,
      bankName: input.bankName?.trim() || null,
      announcement: input.announcement?.trim() || null,
      orderingOpen: input.orderingOpen,
    },
  });

  const prevTime = prev.orderingDeadlineAt?.getTime() ?? null;
  const nextTime = updated.orderingDeadlineAt?.getTime() ?? null;
  if (prevTime !== nextTime && updated.orderingDeadlineAt) {
    const activeUsers = await prisma.user.findMany({
      where: { role: "PARTICIPANT", accountStatus: "ACTIVE" },
      select: { id: true },
    });
    await notifyMany(
      activeUsers.map((u) => u.id),
      {
        title: "تغییر مهلت ثبت سفارش",
        body: `مهلت ثبت و ویرایش سفارش شام به ${formatJalaliDateTime(updated.orderingDeadlineAt)} تغییر یافت.`,
        href: "/",
      },
    );
  }

  await audit({
    actorId: admin.id,
    action: "settings.update",
    entityType: "settings",
    entityId: "default",
    payload: {
      orderingOpen: updated.orderingOpen,
      defaultBudgetToman: updated.defaultBudgetToman,
      orderingDeadlineAt: updated.orderingDeadlineAt?.toISOString() ?? null,
      restaurantId: updated.restaurantId,
      groupSizeLimit: updated.groupSizeLimit,
    },
  });
  return updated;
}

export async function createManualParticipant(
  admin: User,
  input: {
    firstName: string;
    lastName?: string | null;
    displayName?: string | null;
    username?: string | null;
    telegramUsername?: string | null;
    assignedBudgetToman?: number | null;
    role?: Role;
  },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const firstName = input.firstName.trim();
  if (firstName.length < 1) throw Errors.invalid("نام شرکت‌کننده را وارد کنید.");
  const lastName = input.lastName?.trim() || null;
  const displayName = (input.displayName?.trim() || `${firstName}${lastName ? ` ${lastName}` : ""}`).trim();
  const telegramUsername = input.telegramUsername?.replace(/^@/, "").trim() || null;

  if (
    input.assignedBudgetToman != null &&
    (!Number.isInteger(input.assignedBudgetToman) || input.assignedBudgetToman < 0)
  ) {
    throw Errors.invalid("بودجه اختصاصی نامعتبر است.");
  }

  const existing = await prisma.user.findMany({ select: { username: true } });
  const taken = new Set(existing.map((u) => u.username));
  const rawBase = input.username?.trim().toLowerCase() || slugifyName(firstName, lastName);
  const username = uniqueUsername(rawBase, taken);
  const temporaryPassword = generateReadablePassword(randomBytes(16));
  const passwordHash = await hashPassword(temporaryPassword);

  const user = await prisma.user.create({
    data: {
      firstName,
      lastName,
      displayName,
      username,
      telegramUsername,
      passwordHash,
      mustChangePassword: true,
      role: input.role ?? "PARTICIPANT",
      assignedBudgetToman: input.assignedBudgetToman ?? null,
      participation: { create: {} },
    },
  });

  await prisma.importJob.create({
    data: {
      source: "MANUAL",
      actorId: admin.id,
      totalSeen: 1,
      createdCount: 1,
      notes: `ایجاد دستی: ${username}`,
    },
  });

  await audit({
    actorId: admin.id,
    action: "user.manual_create",
    entityType: "user",
    entityId: user.id,
    payload: { username, role: user.role },
  });

  return { user, temporaryPassword };
}

export async function updateUserByAdmin(
  admin: User,
  userId: string,
  input: {
    displayName?: string;
    assignedBudgetToman?: number | null;
    accountStatus?: AccountStatus;
  },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw Errors.notFound("کاربر");
  if (target.id === admin.id && input.accountStatus === "DISABLED") {
    throw Errors.invalid("نمی‌توانید حساب مدیر خودتان را غیرفعال کنید.");
  }
  if (
    input.assignedBudgetToman !== undefined &&
    input.assignedBudgetToman !== null &&
    (!Number.isInteger(input.assignedBudgetToman) || input.assignedBudgetToman < 0)
  ) {
    throw Errors.invalid("بودجه اختصاصی باید عدد صحیح نامنفی به تومان باشد.");
  }

  const budgetChanged =
    input.assignedBudgetToman !== undefined &&
    input.assignedBudgetToman !== target.assignedBudgetToman;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.displayName !== undefined ? { displayName: input.displayName.trim() } : {}),
      ...(input.assignedBudgetToman !== undefined
        ? { assignedBudgetToman: input.assignedBudgetToman }
        : {}),
      ...(input.accountStatus !== undefined ? { accountStatus: input.accountStatus } : {}),
    },
  });

  if (input.accountStatus === "DISABLED") {
    await destroyAllUserSessions(userId);
  }

  if (budgetChanged) {
    const active = await activeOrderForUser(userId);
    const bundle = await loadOrderBundle(active.order.id);
    if (bundle) {
      if (bundle.order.finalizedAt && bundle.money.outstandingPayment > 0) {
        await prisma.dinnerOrder.update({
          where: { id: bundle.order.id },
          data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
        });
      }
      await syncRefundObligation(bundle.order, bundle.money.overpayment);
    }
  }

  await audit({
    actorId: admin.id,
    action: "user.admin_update",
    entityType: "user",
    entityId: userId,
    payload: input,
  });
  return updated;
}

export async function resetPasswordByAdmin(admin: User, userId: string) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw Errors.notFound("کاربر");

  const temporaryPassword = generateReadablePassword(randomBytes(16));
  const passwordHash = await hashPassword(temporaryPassword);

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: true,
    },
  });
  await destroyAllUserSessions(userId);

  await audit({
    actorId: admin.id,
    action: "user.admin_reset_password",
    entityType: "user",
    entityId: userId,
  });

  return { username: target.username, displayName: target.displayName, temporaryPassword };
}
