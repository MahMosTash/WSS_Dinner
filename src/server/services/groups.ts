import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notify, notifyMany } from "@/lib/notify";
import { assertParticipantWritable, getSettings } from "@/server/gate";
import {
  activeOrderForUser,
  getOrCreateGroupOrder,
  getOrCreateIndividualOrder,
  loadOrderBundle,
  snapshotFromRecords,
  syncRefundObligation,
  type MemberView,
} from "@/server/order-context";
import type { Prisma, User } from "@prisma/client";

type DbClient = Prisma.TransactionClient | typeof prisma;

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateInviteCode(): string {
  const bytes = randomBytes(10);
  let out = "";
  for (let i = 0; i < 10; i += 1) {
    out += INVITE_ALPHABET[bytes[i]! % INVITE_ALPHABET.length];
  }
  return out;
}

export function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim();
  // Allow users to paste either a bare code or a full invite URL (.../groups/join/<CODE>)
  const match = trimmed.match(/\/groups\/join\/([a-zA-Z0-9_-]+)/);
  const candidate = match ? match[1]! : trimmed;
  return candidate.replace(/[\s-]+/g, "").toUpperCase();
}

export function formatInviteCode(code: string): string {
  const clean = normalizeInviteCode(code);
  if (clean.length === 10) return `${clean.slice(0, 5)}-${clean.slice(5)}`;
  return clean;
}

async function allocateUniqueInviteCode(db: DbClient = prisma): Promise<string> {
  for (let i = 0; i < 8; i += 1) {
    const code = generateInviteCode();
    const exists = await db.dinnerGroup.findUnique({
      where: { inviteCode: code },
      select: { id: true },
    });
    if (!exists) return code;
  }
  throw new Error("Could not allocate a unique group invite code");
}

async function hasBlockingPayments(orderId: string | null, db: DbClient = prisma) {
  if (!orderId) return false;
  const count = await db.payment.count({
    where: { orderId, status: { in: ["PENDING", "APPROVED"] } },
  });
  return count > 0;
}

export async function listPublicGroups(user: User) {
  const settings = await getSettings();
  const [groups, myMembership] = await Promise.all([
    prisma.dinnerGroup.findMany({
      where: { visibility: "PUBLIC", archivedAt: null },
      include: {
        memberships: { include: { user: { include: { participation: true } } } },
        owner: true,
        order: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.groupMembership.findUnique({ where: { userId: user.id } }),
  ]);
  return groups.map((g) => ({
    ...g,
    memberCount: g.memberships.length,
    capacity: settings.groupSizeLimit,
    isMember: g.memberships.some((m) => m.userId === user.id),
    canJoin:
      !myMembership &&
      (!settings.groupSizeLimit || g.memberships.length < settings.groupSizeLimit),
  }));
}

export async function createGroup(
  user: User,
  input: { name: string; description?: string; visibility: "PUBLIC" | "PRIVATE" },
) {
  await assertParticipantWritable(user);
  const name = input.name.trim();
  if (name.length < 2 || name.length > 40) {
    throw Errors.invalid("نام گروه باید بین ۲ تا ۴۰ کاراکتر باشد.");
  }
  const description = input.description?.trim().slice(0, 200) || null;

  const group = await prisma.$transaction(async (tx) => {
    const participation = await tx.participation.findUnique({ where: { userId: user.id } });
    if (participation?.attendance === "NOT_ATTENDING") {
      throw Errors.invalid("اگر در شام شرکت نمی‌کنید، امکان ساخت گروه وجود ندارد.");
    }
    const current = await tx.groupMembership.findUnique({ where: { userId: user.id } });
    if (current) throw Errors.conflict("ابتدا باید از گروه فعلی خارج شوید.");

    const individual = await tx.dinnerOrder.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });
    if (individual && (await hasBlockingPayments(individual.id, tx))) {
      throw Errors.locked(
        "برای سفارش فردی شما پرداخت ثبت شده است. تشکیل گروه باید با هماهنگی برگزارکننده انجام شود.",
      );
    }

    const inviteCode = await allocateUniqueInviteCode(tx);
    const created = await tx.dinnerGroup.create({
      data: {
        name,
        description,
        visibility: input.visibility,
        inviteCode,
        ownerId: user.id,
        memberships: { create: { userId: user.id } },
      },
    });
    const groupOrder = await tx.dinnerOrder.create({ data: { groupId: created.id } });

    // Move items safely without deleting the individual order row (preserves payment history)
    if (individual && individual.items.length > 0) {
      for (const item of individual.items) {
        await tx.orderItem.create({
          data: {
            orderId: groupOrder.id,
            menuItemId: item.menuItemId,
            nameSnapshot: item.nameSnapshot,
            unitPriceToman: item.unitPriceToman,
            quantity: item.quantity,
            addedById: item.addedById ?? user.id,
          },
        });
      }
      await tx.orderItem.deleteMany({ where: { orderId: individual.id } });
      await tx.dinnerOrder.update({
        where: { id: individual.id },
        data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
      });
    }
    return created;
  });

  await audit({
    actorId: user.id,
    action: "group.create",
    entityType: "group",
    entityId: group.id,
    payload: { name, visibility: input.visibility },
  });
  return group;
}

export async function joinPublicGroup(user: User, groupId: string, confirmMerge: boolean) {
  await assertParticipantWritable(user);
  return joinGroup(user, groupId, { confirmMerge, viaInvite: false });
}

async function joinGroup(
  user: User,
  groupId: string,
  opts: { confirmMerge: boolean; viaInvite: boolean },
) {
  const settings = await getSettings();

  const { group, groupOrderId, otherUserIds } = await prisma.$transaction(async (tx) => {
    const participation = await tx.participation.findUnique({ where: { userId: user.id } });
    if (participation?.attendance === "NOT_ATTENDING") {
      throw Errors.invalid("اگر در شام شرکت نمی‌کنید نمی‌توانید به گروه بپیوندید.");
    }
    const existing = await tx.groupMembership.findUnique({ where: { userId: user.id } });
    if (existing) throw Errors.conflict("در حال حاضر عضو یک گروه هستید.");

    const targetGroup = await tx.dinnerGroup.findUnique({
      where: { id: groupId },
      include: { memberships: true, order: true },
    });
    if (!targetGroup || targetGroup.archivedAt) throw Errors.notFound("گروه");
    if (!opts.viaInvite && targetGroup.visibility !== "PUBLIC") {
      throw Errors.forbidden();
    }
    if (settings.groupSizeLimit && targetGroup.memberships.length >= settings.groupSizeLimit) {
      throw Errors.conflict("ظرفیت این گروه تکمیل است.");
    }

    const individual = await tx.dinnerOrder.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });
    const hasItems = Boolean(individual?.items.some((i) => i.quantity > 0));
    if (individual && (await hasBlockingPayments(individual.id, tx))) {
      throw Errors.locked(
        "برای سفارش فعلی شما پرداخت در انتظار یا تأییدشده ثبت شده است. تغییر گروه فقط از طریق برگزارکننده ممکن است.",
      );
    }
    if (hasItems && !opts.confirmMerge) {
      throw Errors.conflict(
        "سفارش فردی فعلی شما با سفارش گروه ادغام می‌شود. برای ادامه تأیید کنید.",
      );
    }

    await tx.groupMembership.create({ data: { groupId, userId: user.id } });
    const groupOrder = targetGroup.order ?? (await tx.dinnerOrder.create({ data: { groupId } }));

    if (individual && individual.items.length > 0) {
      for (const item of individual.items) {
        const current = await tx.orderItem.findUnique({
          where: { orderId_menuItemId: { orderId: groupOrder.id, menuItemId: item.menuItemId } },
        });
        if (current) {
          await tx.orderItem.update({
            where: { id: current.id },
            data: { quantity: current.quantity + item.quantity, addedById: user.id },
          });
        } else {
          await tx.orderItem.create({
            data: {
              orderId: groupOrder.id,
              menuItemId: item.menuItemId,
              nameSnapshot: item.nameSnapshot,
              unitPriceToman: item.unitPriceToman,
              quantity: item.quantity,
              addedById: user.id,
            },
          });
        }
      }
      await tx.orderItem.deleteMany({ where: { orderId: individual.id } });
      await tx.dinnerOrder.update({
        where: { id: individual.id },
        data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
      });
    }

    await tx.dinnerOrder.update({
      where: { id: groupOrder.id },
      data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
    });

    // Cancel any other pending invitations to this group for this user
    await tx.groupInvitation.updateMany({
      where: { groupId, inviteeId: user.id, status: "PENDING" },
      data: { status: "ACCEPTED", resolvedAt: new Date() },
    });

    return {
      group: targetGroup,
      groupOrderId: groupOrder.id,
      otherUserIds: targetGroup.memberships.map((m) => m.userId),
    };
  });

  const bundle = await loadOrderBundle(groupOrderId);
  if (bundle) await syncRefundObligation(bundle.order, bundle.money.overpayment);

  await notifyMany(otherUserIds, {
    title: "عضو جدید در گروه",
    body: `${user.displayName} به گروه «${group.name}» پیوست. بودجه گروه به‌روز شد.`,
    href: `/groups/${group.id}`,
  });
  await audit({
    actorId: user.id,
    action: "group.join",
    entityType: "group",
    entityId: groupId,
    payload: { viaInvite: opts.viaInvite, mergedItems: opts.confirmMerge },
  });
  return group;
}

export async function leaveGroup(user: User) {
  await assertParticipantWritable(user);

  const result = await prisma.$transaction(async (tx) => {
    const membership = await tx.groupMembership.findUnique({
      where: { userId: user.id },
      include: {
        group: {
          include: {
            memberships: { orderBy: { joinedAt: "asc" } },
            order: true,
          },
        },
      },
    });
    if (!membership) throw Errors.notFound("عضویت گروه");
    if (membership.group.order && (await hasBlockingPayments(membership.group.order.id, tx))) {
      throw Errors.locked(
        "برای سفارش گروه پرداخت در انتظار یا تأییدشده وجود دارد. خروج از گروه باید توسط برگزارکننده بررسی شود.",
      );
    }

    const others = membership.group.memberships.filter((m) => m.userId !== user.id);
    await tx.groupMembership.delete({ where: { id: membership.id } });

    let nextOwnerId: string | null = null;
    if (others.length === 0) {
      // Archive group safely; keep order record for audit/financial history
      if (membership.group.order) {
        await tx.dinnerOrder.update({
          where: { id: membership.group.order.id },
          data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
        });
      }
      await tx.dinnerGroup.update({
        where: { id: membership.groupId },
        data: { archivedAt: new Date() },
      });
      await tx.groupInvitation.updateMany({
        where: { groupId: membership.groupId, status: "PENDING" },
        data: { status: "CANCELLED", resolvedAt: new Date() },
      });
    } else {
      if (membership.group.ownerId === user.id) {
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
      }
    }

    await getOrCreateIndividualOrder(user.id, tx);

    return {
      groupId: membership.groupId,
      groupName: membership.group.name,
      groupOrderId: membership.group.order?.id ?? null,
      otherIds: others.map((m) => m.userId),
      nextOwnerId,
    };
  });

  if (result.groupOrderId) {
    const bundle = await loadOrderBundle(result.groupOrderId);
    if (bundle) await syncRefundObligation(bundle.order, bundle.money.overpayment);
  }

  if (result.nextOwnerId) {
    await notify({
      userId: result.nextOwnerId,
      title: "انتقال مالکیت گروه",
      body: `مالکیت گروه «${result.groupName}» پس از خروج ${user.displayName} به شما منتقل شد.`,
      href: `/groups/${result.groupId}`,
    });
  }
  await notifyMany(result.otherIds, {
    title: "خروج عضو از گروه",
    body: `${user.displayName} از گروه «${result.groupName}» خارج شد. بودجه گروه به‌روز شد.`,
    href: `/groups/${result.groupId}`,
  });
  await audit({
    actorId: user.id,
    action: "group.leave",
    entityType: "group",
    entityId: result.groupId,
  });
}

export async function inviteToGroup(user: User, inviteeId: string) {
  await assertParticipantWritable(user);
  const settings = await getSettings();
  const membership = await prisma.groupMembership.findUnique({
    where: { userId: user.id },
    include: { group: { include: { memberships: true } } },
  });
  if (!membership || membership.group.archivedAt) throw Errors.invalid("ابتدا باید عضو یک گروه باشید.");
  if (membership.group.ownerId !== user.id && user.role !== "ADMIN") {
    throw Errors.forbidden();
  }
  if (settings.groupSizeLimit && membership.group.memberships.length >= settings.groupSizeLimit) {
    throw Errors.conflict("ظرفیت گروه پر است.");
  }
  const invitee = await prisma.user.findUnique({
    where: { id: inviteeId },
    include: { participation: true, membership: true },
  });
  if (!invitee || invitee.accountStatus !== "ACTIVE") throw Errors.notFound("شرکت‌کننده");
  if (invitee.id === user.id) throw Errors.invalid("نمی‌توانید خودتان را دعوت کنید.");
  if (invitee.participation?.attendance === "NOT_ATTENDING") {
    throw Errors.invalid("این شرکت‌کننده اعلام کرده که در شام حضور ندارد.");
  }
  if (invitee.membership) throw Errors.conflict("این کاربر در حال حاضر عضو گروه دیگری است.");
  const pending = await prisma.groupInvitation.findFirst({
    where: { groupId: membership.groupId, inviteeId, status: "PENDING" },
  });
  if (pending) throw Errors.conflict("دعوت قبلی برای این کاربر هنوز در انتظار پاسخ است.");

  const invitation = await prisma.groupInvitation.create({
    data: { groupId: membership.groupId, inviterId: user.id, inviteeId },
  });
  await notify({
    userId: inviteeId,
    title: "دعوت به گروه",
    body: `${user.displayName} شما را به گروه «${membership.group.name}» دعوت کرده است.`,
    href: "/groups",
  });
  await audit({
    actorId: user.id,
    action: "group.invite",
    entityType: "invitation",
    entityId: invitation.id,
    payload: { groupId: membership.groupId, inviteeId },
  });
  return invitation;
}

export async function respondInvitation(
  user: User,
  invitationId: string,
  accept: boolean,
  confirmMerge: boolean,
) {
  await assertParticipantWritable(user);
  const invitation = await prisma.groupInvitation.findUnique({
    where: { id: invitationId },
    include: { group: true },
  });
  if (!invitation || invitation.inviteeId !== user.id) throw Errors.notFound("دعوت‌نامه");
  if (invitation.status !== "PENDING") throw Errors.conflict("این دعوت‌نامه دیگر معتبر نیست.");
  if (invitation.group.archivedAt) throw Errors.conflict("این گروه دیگر فعال نیست.");

  if (!accept) {
    await prisma.groupInvitation.update({
      where: { id: invitationId },
      data: { status: "DECLINED", resolvedAt: new Date() },
    });
    await notify({
      userId: invitation.inviterId,
      title: "رد دعوت‌نامه",
      body: `${user.displayName} دعوت گروه «${invitation.group.name}» را نپذیرفت.`,
      href: `/groups/${invitation.groupId}`,
    });
    await audit({
      actorId: user.id,
      action: "group.invite_decline",
      entityType: "invitation",
      entityId: invitationId,
    });
    return;
  }

  await joinGroup(user, invitation.groupId, { confirmMerge, viaInvite: true });
  await notify({
    userId: invitation.inviterId,
    title: "پذیرش دعوت‌نامه",
    body: `${user.displayName} دعوت گروه «${invitation.group.name}» را پذیرفت.`,
    href: `/groups/${invitation.groupId}`,
  });
}

export async function cancelInvitation(user: User, invitationId: string) {
  await assertParticipantWritable(user);
  const invitation = await prisma.groupInvitation.findUnique({
    where: { id: invitationId },
    include: { group: true },
  });
  if (!invitation) throw Errors.notFound("دعوت‌نامه");
  if (invitation.inviterId !== user.id && invitation.group.ownerId !== user.id && user.role !== "ADMIN") {
    throw Errors.forbidden();
  }
  if (invitation.status !== "PENDING") throw Errors.conflict("این دعوت‌نامه قابل لغو نیست.");
  await prisma.groupInvitation.update({
    where: { id: invitationId },
    data: { status: "CANCELLED", resolvedAt: new Date() },
  });
  await audit({
    actorId: user.id,
    action: "group.invite_cancel",
    entityType: "invitation",
    entityId: invitationId,
  });
}

export async function transferOwnership(actor: User, groupId: string, nextOwnerId: string) {
  if (actor.role !== "ADMIN") await assertParticipantWritable(actor);
  const group = await prisma.dinnerGroup.findUnique({
    where: { id: groupId },
    include: { memberships: true },
  });
  if (!group || group.archivedAt) throw Errors.notFound("گروه");
  if (actor.role !== "ADMIN" && group.ownerId !== actor.id) throw Errors.forbidden();
  if (!group.memberships.some((m) => m.userId === nextOwnerId)) {
    throw Errors.invalid("مالک جدید باید عضو همین گروه باشد.");
  }
  await prisma.dinnerGroup.update({ where: { id: groupId }, data: { ownerId: nextOwnerId } });
  await notify({
    userId: nextOwnerId,
    title: "مالکیت گروه",
    body: `مالکیت گروه «${group.name}» به شما منتقل شد.`,
    href: `/groups/${groupId}`,
  });
  await audit({
    actorId: actor.id,
    action: "group.transfer",
    entityType: "group",
    entityId: groupId,
    payload: { previousOwnerId: group.ownerId, nextOwnerId },
  });
}

export async function adminResolveMembership(
  admin: User,
  userId: string,
  action: "force-leave" | "force-join",
  groupId?: string,
  reason?: string,
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const targetUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!targetUser) throw Errors.notFound("کاربر");

  const affectedOrderIds: string[] = [];

  await prisma.$transaction(async (tx) => {
    const current = await tx.groupMembership.findUnique({
      where: { userId },
      include: {
        group: { include: { memberships: { orderBy: { joinedAt: "asc" } }, order: true } },
      },
    });

    if (current) {
      const others = current.group.memberships.filter((m) => m.userId !== userId);
      await tx.groupMembership.delete({ where: { id: current.id } });
      if (others.length === 0) {
        await tx.dinnerGroup.update({
          where: { id: current.groupId },
          data: { archivedAt: new Date() },
        });
      } else if (current.group.ownerId === userId) {
        await tx.dinnerGroup.update({
          where: { id: current.groupId },
          data: { ownerId: others[0]!.userId },
        });
      }
      if (current.group.order) {
        await tx.dinnerOrder.update({
          where: { id: current.group.order.id },
          data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
        });
        affectedOrderIds.push(current.group.order.id);
      }
    }

    if (action === "force-leave") {
      await getOrCreateIndividualOrder(userId, tx);
      return;
    }

    if (!groupId) throw Errors.invalid("گروه مقصد انتخاب نشده است.");
    const dest = await tx.dinnerGroup.findUnique({
      where: { id: groupId },
      include: { order: true },
    });
    if (!dest || dest.archivedAt) throw Errors.notFound("گروه مقصد");

    await tx.groupMembership.create({ data: { groupId, userId } });
    const destOrder = dest.order ?? (await tx.dinnerOrder.create({ data: { groupId } }));
    await tx.dinnerOrder.update({
      where: { id: destOrder.id },
      data: { finalizedAt: null, finalizedById: null, version: { increment: 1 } },
    });
    affectedOrderIds.push(destOrder.id);
  });

  for (const oid of affectedOrderIds) {
    const bundle = await loadOrderBundle(oid);
    if (bundle) await syncRefundObligation(bundle.order, bundle.money.overpayment);
  }

  await notify({
    userId,
    title: "تغییر وضعیت گروه توسط برگزارکننده",
    body:
      action === "force-leave"
        ? "عضویت شما در گروه توسط برگزارکننده تغییر یافت و به حالت فردی منتقل شدید."
        : "عضویت شما در گروه توسط برگزارکننده به‌روزرسانی شد.",
    href: "/groups",
  });

  await audit({
    actorId: admin.id,
    action: action === "force-leave" ? "group.admin_force_leave" : "group.admin_force_join",
    entityType: "user",
    entityId: userId,
    payload: { groupId: groupId ?? null, reason: reason ?? null },
  });
}

export async function groupDetail(user: User, groupId: string) {
  let group = await prisma.dinnerGroup.findUnique({
    where: { id: groupId },
    include: {
      owner: true,
      memberships: {
        include: { user: { include: { participation: true } } },
        orderBy: { joinedAt: "asc" },
      },
      invitations: {
        where: { status: "PENDING" },
        include: { invitee: true, inviter: true },
        orderBy: { createdAt: "desc" },
      },
      order: true,
    },
  });
  if (!group || group.archivedAt) throw Errors.notFound("گروه");
  const isMember = group.memberships.some((m) => m.userId === user.id);
  if (!isMember && group.visibility === "PRIVATE" && user.role !== "ADMIN") {
    throw Errors.forbidden();
  }
  if (!group.inviteCode) {
    const code = await allocateUniqueInviteCode();
    await prisma.dinnerGroup.update({ where: { id: group.id }, data: { inviteCode: code } });
    group = { ...group, inviteCode: code };
  }
  const order = group.order ?? (await getOrCreateGroupOrder(group.id));
  const bundle = await loadOrderBundle(order.id);
  return { group, isMember, isOwner: group.ownerId === user.id, bundle };
}

export async function regenerateInviteCode(actor: User, groupId: string) {
  if (actor.role !== "ADMIN") await assertParticipantWritable(actor);
  const group = await prisma.dinnerGroup.findUnique({ where: { id: groupId } });
  if (!group || group.archivedAt) throw Errors.notFound("گروه");
  if (actor.role !== "ADMIN" && group.ownerId !== actor.id) {
    throw Errors.forbidden();
  }
  const inviteCode = await allocateUniqueInviteCode();
  await prisma.dinnerGroup.update({ where: { id: groupId }, data: { inviteCode } });
  await audit({
    actorId: actor.id,
    action: "group.regenerate_invite_code",
    entityType: "group",
    entityId: groupId,
  });
  return inviteCode;
}

export async function lookupGroupByInviteCode(rawCode: string) {
  const code = normalizeInviteCode(rawCode);
  if (code.length < 6 || code.length > 24) return null;
  const settings = await getSettings();
  const group = await prisma.dinnerGroup.findUnique({
    where: { inviteCode: code },
    include: {
      owner: { select: { id: true, displayName: true } },
      memberships: {
        include: { user: { select: { id: true, displayName: true } } },
        orderBy: { joinedAt: "asc" },
      },
    },
  });
  if (!group || group.archivedAt) return null;
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    visibility: group.visibility,
    inviteCode: group.inviteCode!,
    ownerName: group.owner.displayName,
    memberCount: group.memberships.length,
    capacity: settings.groupSizeLimit,
    members: group.memberships.map((m) => ({
      userId: m.user.id,
      displayName: m.user.displayName,
    })),
  };
}

export async function joinGroupByInviteCode(
  user: User,
  rawCode: string,
  confirmMerge: boolean,
) {
  await assertParticipantWritable(user);
  const code = normalizeInviteCode(rawCode);
  if (code.length < 6 || code.length > 24) {
    throw Errors.invalid("کد یا لینک دعوت معتبر نیست.");
  }
  const group = await prisma.dinnerGroup.findUnique({
    where: { inviteCode: code },
    select: { id: true, archivedAt: true },
  });
  if (!group || group.archivedAt) {
    throw Errors.notFound("کد دعوت گروه");
  }
  return joinGroup(user, group.id, { confirmMerge, viaInvite: true });
}

export type InvitableUserOption = {
  id: string;
  displayName: string;
  firstName: string;
  lastName: string | null;
  username: string;
  telegramUsername: string | null;
  attendance: "PENDING" | "ATTENDING" | "NOT_ATTENDING";
  inGroup: boolean;
  inThisGroup: boolean;
  alreadyInvited: boolean;
};

export async function listUsersForGroupInvite(groupId: string): Promise<InvitableUserOption[]> {
  const [users, pendingInvites] = await Promise.all([
    prisma.user.findMany({
      where: { accountStatus: "ACTIVE" },
      include: {
        participation: true,
        membership: { select: { groupId: true } },
      },
      orderBy: [{ displayName: "asc" }, { username: "asc" }],
    }),
    prisma.groupInvitation.findMany({
      where: { groupId, status: "PENDING" },
      select: { inviteeId: true },
    }),
  ]);
  const pendingSet = new Set(pendingInvites.map((i) => i.inviteeId));
  return users.map((u) => ({
    id: u.id,
    displayName: u.displayName,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    telegramUsername: u.telegramUsername,
    attendance: u.participation?.attendance ?? "PENDING",
    inGroup: Boolean(u.membership),
    inThisGroup: u.membership?.groupId === groupId,
    alreadyInvited: pendingSet.has(u.id),
  }));
}

export function budgetPreview(members: MemberView[]) {
  return snapshotFromRecords({
    members,
    items: [],
    payments: [],
    refunds: [],
    finalized: false,
  });
}

export async function myGroupState(user: User) {
  const [current, invitations, individualOrder] = await Promise.all([
    activeOrderForUser(user.id),
    prisma.groupInvitation.findMany({
      where: { inviteeId: user.id, status: "PENDING", group: { archivedAt: null } },
      include: { group: { include: { owner: true, memberships: true } }, inviter: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.dinnerOrder.findUnique({
      where: { userId: user.id },
      include: { items: true, payments: { where: { status: { in: ["PENDING", "APPROVED"] } } } },
    }),
  ]);
  const hasIndividualItems = Boolean(individualOrder?.items.some((i) => i.quantity > 0));
  const hasIndividualBlockingPayments = Boolean(individualOrder && individualOrder.payments.length > 0);
  return { current, invitations, hasIndividualItems, hasIndividualBlockingPayments };
}
