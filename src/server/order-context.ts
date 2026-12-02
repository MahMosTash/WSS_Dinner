import { prisma } from "@/lib/prisma";
import {
  allocatedBudgetForMembers,
  attendanceCounts,
  computeFinances,
  computeOrderTotalWithTax,
  sumItemTotal,
} from "@/lib/domain/finance";
import { deriveOrderStatus } from "@/lib/domain/order-status";
import { effectiveBudget, getSettings } from "@/server/gate";
import type { Attendance, DinnerOrder, OrderItem, Payment, Prisma, Refund } from "@prisma/client";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type MemberView = {
  userId: string;
  displayName: string;
  username: string;
  telegramUsername: string | null;
  attendance: Attendance;
  plusOne: boolean;
  budgetToman: number;
};

export async function getOrCreateIndividualOrder(userId: string, db: DbClient = prisma) {
  const existing = await db.dinnerOrder.findUnique({ where: { userId } });
  if (existing) return existing;
  return db.dinnerOrder.create({ data: { userId } });
}

export async function getOrCreateGroupOrder(groupId: string, db: DbClient = prisma) {
  const existing = await db.dinnerOrder.findUnique({ where: { groupId } });
  if (existing) return existing;
  return db.dinnerOrder.create({ data: { groupId } });
}

export async function activeOrderForUser(userId: string, db: DbClient = prisma) {
  const membership = await db.groupMembership.findUnique({
    where: { userId },
    include: { group: { include: { order: true } } },
  });
  if (membership && !membership.group.archivedAt) {
    const order = membership.group.order ?? (await getOrCreateGroupOrder(membership.groupId, db));
    return {
      kind: "GROUP" as const,
      order,
      groupId: membership.groupId,
      groupName: membership.group.name,
      ownerId: membership.group.ownerId,
    };
  }
  const order = await getOrCreateIndividualOrder(userId, db);
  return {
    kind: "INDIVIDUAL" as const,
    order,
    groupId: null as string | null,
    groupName: null as string | null,
    ownerId: userId,
  };
}

export async function membersForOrder(
  order: { userId: string | null; groupId: string | null },
  db: DbClient = prisma,
): Promise<MemberView[]> {
  const settings = await getSettings();
  if (order.groupId) {
    const memberships = await db.groupMembership.findMany({
      where: { groupId: order.groupId },
      include: { user: { include: { participation: true } } },
      orderBy: { joinedAt: "asc" },
    });
    return memberships.map((m) => ({
      userId: m.userId,
      displayName: m.user.displayName,
      username: m.user.username,
      telegramUsername: m.user.telegramUsername,
      attendance: m.user.participation?.attendance ?? "PENDING",
      plusOne: m.user.participation?.plusOne ?? false,
      budgetToman: effectiveBudget(m.user, settings.defaultBudgetToman),
    }));
  }
  if (!order.userId) return [];
  const user = await db.user.findUnique({
    where: { id: order.userId },
    include: { participation: true },
  });
  if (!user) return [];
  return [
    {
      userId: user.id,
      displayName: user.displayName,
      username: user.username,
      telegramUsername: user.telegramUsername,
      attendance: user.participation?.attendance ?? "PENDING",
      plusOne: user.participation?.plusOne ?? false,
      budgetToman: effectiveBudget(user, settings.defaultBudgetToman),
    },
  ];
}

export function snapshotFromRecords(input: {
  members: Pick<MemberView, "attendance" | "plusOne" | "budgetToman">[];
  items: Pick<OrderItem, "quantity" | "unitPriceToman">[];
  payments: Pick<Payment, "status" | "verifiedAmount" | "declaredAmount">[];
  refunds: Pick<Refund, "kind" | "amountToman">[];
  finalized: boolean;
}) {
  const allocated = allocatedBudgetForMembers(input.members);
  const orderSubtotal = sumItemTotal(input.items);
  const { tax: orderTax, total: orderTotal } = computeOrderTotalWithTax(orderSubtotal);
  const approvedPayments = input.payments
    .filter((p) => p.status === "APPROVED")
    .reduce((s, p) => s + (p.verifiedAmount ?? 0), 0);
  const recordedRefunds = input.refunds
    .filter((r) => r.kind === "RECORDED")
    .reduce((s, r) => s + r.amountToman, 0);
  const money = computeFinances({
    allocatedBudget: allocated,
    orderSubtotal,
    orderTax,
    orderTotal,
    approvedPayments,
    recordedRefunds,
  });
  const pendingPayments = input.payments.filter((p) => p.status === "PENDING").length;
  const rejected = input.payments.filter((p) => p.status === "REJECTED");
  const latestRejectedWithoutNewerPending =
    pendingPayments === 0 && rejected.length > 0 && money.outstandingPayment > 0;
  const status = deriveOrderStatus({
    hasItems: input.items.some((i) => i.quantity > 0),
    finalized: input.finalized,
    outstandingPayment: money.outstandingPayment,
    pendingPayments,
    latestRejectedWithoutNewerPending,
  });
  const counts = attendanceCounts(input.members);
  const refundObligation = money.refundObligation;
  const recordedRefundTotal = recordedRefunds;
  return { money, status, counts, pendingPayments, refundObligation, recordedRefundTotal };
}

export async function loadOrderBundle(orderId: string, db: DbClient = prisma) {
  const order = await db.dinnerOrder.findUnique({
    where: { id: orderId },
    include: {
      items: {
        include: { menuItem: { include: { category: true } }, addedBy: true },
        orderBy: { updatedAt: "asc" },
      },
      payments: {
        include: { submitter: true, reviewer: true },
        orderBy: { createdAt: "desc" },
      },
      refunds: { include: { recordedBy: true }, orderBy: { createdAt: "desc" } },
      user: { include: { participation: true, membership: true } },
      group: {
        include: {
          memberships: {
            include: { user: { include: { participation: true } } },
            orderBy: { joinedAt: "asc" },
          },
          owner: true,
        },
      },
      finalizedBy: true,
    },
  });
  if (!order) return null;
  const members = await membersForOrder(order, db);
  const snap = snapshotFromRecords({
    members,
    items: order.items,
    payments: order.payments,
    refunds: order.refunds,
    finalized: Boolean(order.finalizedAt),
  });
  const hasUnavailableItems = order.items.some(
    (i) => i.quantity > 0 && (!i.menuItem.available || Boolean(i.menuItem.archivedAt)),
  );
  return { order, members, hasUnavailableItems, ...snap };
}

export type OrderBundle = NonNullable<Awaited<ReturnType<typeof loadOrderBundle>>>;

export function canAccessOrder(userId: string, role: string, bundle: OrderBundle) {
  if (role === "ADMIN") return true;
  if (bundle.order.userId === userId) return true;
  return bundle.members.some((m) => m.userId === userId);
}

/**
 * Keeps Refund(kind=OBLIGATION) rows strictly equal to the computed overpayment.
 * Note: overpayment from computeFinances already accounts for recordedRefunds
 * via approvedCredit = max(0, approvedPayments - recordedRefunds).
 */
export async function syncRefundObligation(
  order: Pick<DinnerOrder, "id">,
  overpayment: number,
  db: DbClient = prisma,
) {
  const netDesired = Math.max(0, overpayment);
  const existing = await db.refund.findMany({
    where: { orderId: order.id, kind: "OBLIGATION" },
  });
  const currentObligation = existing.reduce((s, r) => s + r.amountToman, 0);
  if (currentObligation === netDesired) return;
  await db.refund.deleteMany({ where: { orderId: order.id, kind: "OBLIGATION" } });
  if (netDesired > 0) {
    await db.refund.create({
      data: {
        orderId: order.id,
        amountToman: netDesired,
        kind: "OBLIGATION",
        note: "اضافه‌پرداخت ناشی از تغییر سفارش یا بودجه",
      },
    });
  }
}

export async function allActiveOrderBundles() {
  const orders = await prisma.dinnerOrder.findMany({
    include: {
      user: { include: { membership: true } },
      group: true,
      items: { select: { id: true } },
      payments: { select: { id: true } },
      refunds: { select: { id: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  const bundles: OrderBundle[] = [];
  for (const order of orders) {
    // Skip empty individual shadow orders for users currently in an active group
    if (
      order.userId &&
      order.user?.membership &&
      order.items.length === 0 &&
      order.payments.length === 0 &&
      order.refunds.length === 0
    ) {
      continue;
    }
    // Skip archived empty group orders with no financial history
    if (
      order.groupId &&
      order.group?.archivedAt &&
      order.items.length === 0 &&
      order.payments.length === 0 &&
      order.refunds.length === 0
    ) {
      continue;
    }
    const bundle = await loadOrderBundle(order.id);
    if (bundle) bundles.push(bundle);
  }
  return bundles;
}
