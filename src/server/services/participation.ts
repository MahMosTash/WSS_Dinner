import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notify, notifyMany } from "@/lib/notify";
import { assertParticipantWritable, getSettings } from "@/server/gate";
import { activeOrderForUser, loadOrderBundle, syncRefundObligation } from "@/server/order-context";
import type { Attendance, User } from "@prisma/client";

export async function getParticipation(userId: string) {
  const existing = await prisma.participation.findUnique({ where: { userId } });
  if (existing) return existing;
  return prisma.participation.create({ data: { userId } });
}

export async function saveOnboarding(
  user: User,
  input: { attendance: Attendance; plusOne: boolean; path: "solo" | "create" | "join" | "later" },
) {
  await assertParticipantWritable(user);
  if (input.attendance !== "ATTENDING" && input.plusOne) {
    throw Errors.invalid("ثبت مهمان همراه فقط زمانی ممکن است که حضور خودتان تأیید شده باشد.");
  }

  const normalizedPlusOne = input.attendance === "ATTENDING" ? input.plusOne : false;
  let affectedOrderId: string | null = null;
  let notifyMembers: { ids: string[]; groupId: string; groupName: string; nextOwnerId: string | null } | null = null;

  const participation = await prisma.$transaction(async (tx) => {
    const prev = await tx.participation.findUnique({ where: { userId: user.id } });
    const membership = await tx.groupMembership.findUnique({
      where: { userId: user.id },
      include: {
        group: {
          include: {
            order: true,
            memberships: { orderBy: { joinedAt: "asc" } },
          },
        },
      },
    });
    const individual = await tx.dinnerOrder.findUnique({ where: { userId: user.id } });

    if (input.attendance === "NOT_ATTENDING") {
      // Check blocking payments on group or individual order
      if (membership?.group.order) {
        const groupPayCount = await tx.payment.count({
          where: { orderId: membership.group.order.id, status: { in: ["PENDING", "APPROVED"] } },
        });
        if (groupPayCount > 0) {
          throw Errors.locked(
            "برای سفارش گروه پرداخت ثبت شده است. تغییر وضعیت حضور به عدم شرکت باید توسط برگزارکننده انجام شود.",
          );
        }
      }
      if (!membership && individual) {
        const indPayCount = await tx.payment.count({
          where: { orderId: individual.id, status: { in: ["PENDING", "APPROVED"] } },
        });
        if (indPayCount > 0) {
          throw Errors.locked(
            "برای سفارش شما پرداخت ثبت شده است. برای انصراف از شام با برگزارکننده هماهنگ کنید.",
          );
        }
      }
    }

    const updated = await tx.participation.upsert({
      where: { userId: user.id },
      update: {
        attendance: input.attendance,
        plusOne: normalizedPlusOne,
        onboardedAt: prev?.onboardedAt ?? new Date(),
      },
      create: {
        userId: user.id,
        attendance: input.attendance,
        plusOne: normalizedPlusOne,
        onboardedAt: new Date(),
      },
    });

    const attendanceChanged = prev?.attendance !== input.attendance;
    const plusOneChanged = prev?.plusOne !== normalizedPlusOne;

    if (input.attendance === "NOT_ATTENDING" && membership) {
      const others = membership.group.memberships.filter((m) => m.userId !== user.id);
      await tx.groupMembership.delete({ where: { id: membership.id } });
      let nextOwnerId: string | null = null;
      if (others.length === 0) {
        await tx.dinnerGroup.update({
          where: { id: membership.groupId },
          data: { archivedAt: new Date() },
        });
      } else if (membership.group.ownerId === user.id) {
        nextOwnerId = others[0]!.userId;
        await tx.dinnerGroup.update({
          where: { id: membership.groupId },
          data: { ownerId: nextOwnerId },
        });
      }
      if (membership.group.order) {
        await tx.dinnerOrder.update({
          where: { id: membership.group.order.id },
          data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
        });
        affectedOrderId = membership.group.order.id;
      }
      notifyMembers = {
        ids: others.map((m) => m.userId),
        groupId: membership.groupId,
        groupName: membership.group.name,
        nextOwnerId,
      };
    } else if (attendanceChanged || plusOneChanged) {
      // Reopen finalized active order because budget or attendee count changed
      const activeOrderId = membership?.group.order?.id ?? individual?.id ?? null;
      if (activeOrderId) {
        await tx.dinnerOrder.update({
          where: { id: activeOrderId },
          data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
        });
        affectedOrderId = activeOrderId;
      }
    }

    return updated;
  });

  if (affectedOrderId) {
    const bundle = await loadOrderBundle(affectedOrderId);
    if (bundle) await syncRefundObligation(bundle.order, bundle.money.overpayment);
  }

  if (notifyMembers) {
    const nm = notifyMembers as { ids: string[]; groupId: string; groupName: string; nextOwnerId: string | null };
    if (nm.nextOwnerId) {
      await notify({
        userId: nm.nextOwnerId,
        title: "انتقال مالکیت گروه",
        body: `مالکیت گروه «${nm.groupName}» به شما منتقل شد.`,
        href: `/groups/${nm.groupId}`,
      });
    }
    await notifyMany(nm.ids, {
      title: "تغییر حضور عضو گروه",
      body: `${user.displayName} اعلام کرد در شام شرکت نمی‌کند و از گروه خارج شد. بودجه گروه به‌روز شد.`,
      href: `/groups/${nm.groupId}`,
    });
  }

  await audit({
    actorId: user.id,
    action: "participation.save",
    entityType: "user",
    entityId: user.id,
    payload: { attendance: input.attendance, plusOne: normalizedPlusOne, path: input.path },
  });
  return { participation, path: input.path };
}

export async function updateAttendance(user: User, attendance: Attendance, plusOne: boolean) {
  return saveOnboarding(user, { attendance, plusOne, path: "later" });
}

export async function dashboardPayload(user: User) {
  const { myOrder } = await import("@/server/services/orders");
  const { myGroupState } = await import("@/server/services/groups");
  const [settings, participation, groupState, order, unread, recentNotifications] = await Promise.all([
    getSettings(),
    getParticipation(user.id),
    myGroupState(user),
    myOrder(user),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);
  const restaurant = settings.restaurantId
    ? await prisma.restaurant.findUnique({ where: { id: settings.restaurantId } })
    : null;
  return {
    user,
    settings,
    restaurant,
    participation,
    ...groupState,
    order,
    unread,
    recentNotifications,
  };
}

export { activeOrderForUser, loadOrderBundle };
