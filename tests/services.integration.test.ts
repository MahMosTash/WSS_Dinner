import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { prisma, resetPrismaForTests } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { importParticipants } from "@/server/services/import";
import { saveOnboarding, updateAttendance } from "@/server/services/participation";
import {
  adminResolveMembership,
  createGroup,
  groupDetail,
  inviteToGroup,
  joinGroupByInviteCode,
  joinPublicGroup,
  leaveGroup,
  listUsersForGroupInvite,
  regenerateInviteCode,
  respondInvitation,
} from "@/server/services/groups";
import { finalizeOrder, myOrder, setItemQuantity } from "@/server/services/orders";
import {
  recordRefund,
  resolvePostDeadlinePayment,
  reviewPayment,
  submitPayment,
} from "@/server/services/payments";
import {
  createRestaurant,
  toggleMenuItemAvailability,
  upsertCategory,
  upsertMenuItem,
} from "@/server/services/menu";
import {
  attendanceExport,
  detailedOrderExport,
  financialExport,
  restaurantOrderExport,
} from "@/server/services/reports";
import { updateEventSettings, updateUserByAdmin } from "@/server/services/admin";
import type { User } from "@prisma/client";

const tmpDir = mkdtempSync(path.join(os.tmpdir(), "wss-dinner-test-"));
const dbPath = path.join(tmpDir, "test.db");

function fakePngFile(name = "receipt.png") {
  // Valid PNG header + minimal bytes
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  return new File([bytes], name, { type: "image/png" });
}

async function seedBase() {
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.dinnerOrder.deleteMany();
  await prisma.groupInvitation.deleteMany();
  await prisma.groupMembership.deleteMany();
  await prisma.dinnerGroup.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.menuCategory.deleteMany();
  await prisma.eventSettings.deleteMany();
  await prisma.restaurant.deleteMany();
  await prisma.participation.deleteMany();
  await prisma.session.deleteMany();
  await prisma.loginAttempt.deleteMany();
  await prisma.importJob.deleteMany();
  await prisma.user.deleteMany();

  const admin = await prisma.user.create({
    data: {
      firstName: "مدیر",
      displayName: "مدیر رویداد",
      username: "admin",
      passwordHash: await hashPassword("AdminPassword123!"),
      mustChangePassword: false,
      role: "ADMIN",
      participation: { create: { attendance: "ATTENDING", onboardedAt: new Date() } },
    },
  });

  const rest = await createRestaurant(admin, { name: "میخوش", branch: "سعادت‌آباد" });
  const cat = await upsertCategory(admin, { restaurantId: rest.id, name: "پیتزا" });
  const pizzaA = await upsertMenuItem(admin, {
    restaurantId: rest.id,
    categoryId: cat.id,
    nameFa: "پیتزا مخلوط",
    priceToman: 500_000,
    available: true,
    published: true,
    sortOrder: 0,
  });
  const pizzaB = await upsertMenuItem(admin, {
    restaurantId: rest.id,
    categoryId: cat.id,
    nameFa: "پیتزا رست بیف",
    priceToman: 900_000,
    available: true,
    published: true,
    sortOrder: 1,
  });

  await prisma.eventSettings.create({
    data: {
      id: "default",
      title: "شام WSS",
      restaurantId: rest.id,
      defaultBudgetToman: 600_000,
      orderingDeadlineAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      orderingOpen: true,
      bankCardNumber: "6037997512345678",
      bankAccountHolder: "WSS",
    },
  });

  const makeUser = async (username: string, displayName: string, assignedBudgetToman?: number) =>
    prisma.user.create({
      data: {
        firstName: displayName,
        displayName,
        username,
        passwordHash: await hashPassword("TempPass12345!"),
        mustChangePassword: false,
        role: "PARTICIPANT",
        assignedBudgetToman: assignedBudgetToman ?? null,
        participation: { create: { attendance: "ATTENDING", onboardedAt: new Date() } },
      },
    });

  const ali = await makeUser("ali", "علی رضایی");
  const sara = await makeUser("sara", "سارا محمدی", 800_000); // custom higher budget
  const reza = await makeUser("reza", "رضا کریمی");

  return { admin, rest, cat, pizzaA, pizzaB, ali, sara, reza };
}

beforeAll(() => {
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env.RECEIPT_DIR = path.join(tmpDir, "receipts");
  process.env.CREDENTIAL_EXPORT_DIR = path.join(tmpDir, "creds");
  resetPrismaForTests();
  execSync("npx prisma migrate deploy", {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: `file:${dbPath}` },
    stdio: "pipe",
  });
});

afterAll(() => {
  resetPrismaForTests();
  rmSync(tmpDir, { recursive: true, force: true });
});

describe("End-to-end business rules & workflows", () => {
  let ctx: Awaited<ReturnType<typeof seedBase>>;

  beforeEach(async () => {
    ctx = await seedBase();
  });

  it("Scenario A: individual order within budget -> finalize", async () => {
    const initial = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, initial.bundle.order.version);
    const afterAdd = await myOrder(ctx.ali);
    expect(afterAdd.bundle.money.orderSubtotal).toBe(500_000);
    expect(afterAdd.bundle.money.orderTax).toBe(50_000);
    expect(afterAdd.bundle.money.orderTotal).toBe(550_000);
    expect(afterAdd.bundle.money.remainingBudget).toBe(50_000);
    expect(afterAdd.bundle.status).toBe("READY_TO_FINALIZE");

    const finalized = await finalizeOrder(ctx.ali, afterAdd.bundle.order.version);
    expect(finalized?.status).toBe("FINALIZED");
  });

  it("Scenario B: private group, invitations, IDOR check, mixed budgets, plus-ones, merge", async () => {
    // Sara already picked 1 pizzaA individually before joining
    const saraInit = await myOrder(ctx.sara);
    await setItemQuantity(ctx.sara, ctx.pizzaA.id, 1, saraInit.bundle.order.version);

    // Ali creates a private group
    const group = await createGroup(ctx.ali, { name: "تیم فنی", visibility: "PRIVATE" });

    // Reza (non-member) cannot view private group details (IDOR check)
    await expect(groupDetail(ctx.reza, group.id)).rejects.toThrow();

    // Ali invites Sara; Sara adds plus-one and accepts with merge confirmation
    const inv = await inviteToGroup(ctx.ali, ctx.sara.id);
    await updateAttendance(ctx.sara, "ATTENDING", true);

    // Without confirmMerge, accepting with existing items must fail
    await expect(respondInvitation(ctx.sara, inv.id, true, false)).rejects.toThrow();
    await respondInvitation(ctx.sara, inv.id, true, true);

    // Check pooled budget: Ali (600k) + Sara (800k) = 1.4M; plus-one adds 0 budget, +1 attendee!
    const groupOrder = await myOrder(ctx.ali);
    expect(groupOrder.bundle.money.allocatedBudget).toBe(1_400_000);
    expect(groupOrder.bundle.counts).toEqual({
      originalParticipants: 2,
      plusOnes: 1,
      totalAttendees: 3,
    });
    // Sara's 1 pizzaA (500k + 10% tax = 550k) was merged into group order
    expect(groupOrder.bundle.money.orderSubtotal).toBe(500_000);
    expect(groupOrder.bundle.money.orderTax).toBe(50_000);
    expect(groupOrder.bundle.money.orderTotal).toBe(550_000);

    // Non-owner Sara cannot finalize group order
    await expect(finalizeOrder(ctx.sara, groupOrder.bundle.order.version)).rejects.toThrow();
    // Owner Ali can finalize
    const fin = await finalizeOrder(ctx.ali, groupOrder.bundle.order.version);
    expect(fin?.status).toBe("FINALIZED");
  });

  it("Enforces group size limit under concurrent joins and prevents joining two groups", async () => {
    await updateEventSettings(ctx.admin, {
      title: "شام WSS",
      eventAt: null,
      location: null,
      restaurantId: ctx.rest.id,
      defaultBudgetToman: 600_000,
      groupSizeLimit: 2,
      orderingDeadlineAt: new Date(Date.now() + 86_400_000),
      bankCardNumber: "6037997512345678",
      bankSheba: null,
      bankAccountHolder: "WSS",
      bankName: null,
      announcement: null,
      orderingOpen: true,
    });

    const pubGroup = await createGroup(ctx.ali, { name: "گروه عمومی", visibility: "PUBLIC" });
    const results = await Promise.allSettled([
      joinPublicGroup(ctx.sara, pubGroup.id, true),
      joinPublicGroup(ctx.reza, pubGroup.id, true),
    ]);
    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;
    expect(succeeded).toBe(1);
    expect(failed).toBe(1);

    const winner = results[0]!.status === "fulfilled" ? ctx.sara : ctx.reza;
    await expect(createGroup(winner, { name: "گروه دوم", visibility: "PUBLIC" })).rejects.toThrow();
  });

  it("Scenario C & D: above budget, partial & rejected payments, verified amount, no duplicate approval", async () => {
    // Ali orders 2 × 900k = 1.8M + 10% tax = 1.98M with 600k budget -> 1.38M outstanding
    const init = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaB.id, 2, init.bundle.order.version);
    const over = await myOrder(ctx.ali);
    expect(over.bundle.money.orderSubtotal).toBe(1_800_000);
    expect(over.bundle.money.orderTax).toBe(180_000);
    expect(over.bundle.money.orderTotal).toBe(1_980_000);
    expect(over.bundle.money.outstandingPayment).toBe(1_380_000);
    expect(over.bundle.status).toBe("ADDITIONAL_PAYMENT_REQUIRED");

    // Cannot finalize while underfunded
    await expect(finalizeOrder(ctx.ali, over.bundle.order.version)).rejects.toThrow();

    // Submit first receipt -> gets rejected
    const p1 = await submitPayment(ctx.ali, 1_380_000, fakePngFile("bad.png"));
    let cur = await myOrder(ctx.ali);
    expect(cur.bundle.status).toBe("PAYMENT_UNDER_REVIEW");
    await expect(finalizeOrder(ctx.ali, cur.bundle.order.version)).rejects.toThrow();

    await reviewPayment(ctx.admin, p1.id, { approve: false, reason: "تصویر ناخوانا بود" });
    cur = await myOrder(ctx.ali);
    expect(cur.bundle.status).toBe("PAYMENT_REJECTED");

    // Partial payment 1: 700k approved (verified as 700k)
    const p2 = await submitPayment(ctx.ali, 700_000, fakePngFile("part1.png"));
    await reviewPayment(ctx.admin, p2.id, { approve: true, verifiedAmount: 700_000 });
    // Duplicate approval must fail
    await expect(
      reviewPayment(ctx.admin, p2.id, { approve: true, verifiedAmount: 700_000 }),
    ).rejects.toThrow();

    cur = await myOrder(ctx.ali);
    expect(cur.bundle.money.outstandingPayment).toBe(680_000);
    await expect(finalizeOrder(ctx.ali, cur.bundle.order.version)).rejects.toThrow();

    // Partial payment 2: 680k approved -> eligible & finalize
    const p3 = await submitPayment(ctx.ali, 680_000, fakePngFile("part2.png"));
    await reviewPayment(ctx.admin, p3.id, { approve: true, verifiedAmount: 680_000 });

    cur = await myOrder(ctx.ali);
    expect(cur.bundle.money.outstandingPayment).toBe(0);
    expect(cur.bundle.status).toBe("READY_TO_FINALIZE");

    const fin = await finalizeOrder(ctx.ali, cur.bundle.order.version);
    expect(fin?.status).toBe("FINALIZED");
  });

  it("Scenario E: editing finalized order, overpayment & refund reconciliation without double subtraction", async () => {
    const init = await myOrder(ctx.ali);
    // Order 2 × 500k = 1M + 10% tax = 1.1M (budget 600k -> need 500k)
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 2, init.bundle.order.version);
    const p = await submitPayment(ctx.ali, 500_000, fakePngFile());
    await reviewPayment(ctx.admin, p.id, { approve: true, verifiedAmount: 500_000 });
    let cur = await myOrder(ctx.ali);
    await finalizeOrder(ctx.ali, cur.bundle.order.version);

    // Edit finalized order down to 1 × 500k (550k with tax, below 600k budget) -> reopens + 500k refund obligation
    cur = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, cur.bundle.order.version);
    cur = await myOrder(ctx.ali);
    expect(cur.bundle.status).toBe("READY_TO_FINALIZE"); // reopened
    expect(cur.bundle.refundObligation).toBe(500_000);

    // Record partial refund 150k -> obligation drops to 350k (NOT 200k!)
    await recordRefund(ctx.admin, cur.order.id, 150_000, "واریز بخش اول");
    cur = await myOrder(ctx.ali);
    expect(cur.bundle.refundObligation).toBe(350_000);
    expect(cur.bundle.recordedRefundTotal).toBe(150_000);
    const obRows = await prisma.refund.findMany({
      where: { orderId: cur.order.id, kind: "OBLIGATION" },
    });
    expect(obRows.reduce((s, r) => s + r.amountToman, 0)).toBe(350_000);

    // Increase order to 2 × 500k = 1.1M with tax -> remaining 350k credit covers part of 500k -> 150k outstanding
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 2, cur.bundle.order.version);
    cur = await myOrder(ctx.ali);
    expect(cur.bundle.money.approvedCredit).toBe(350_000);
    expect(cur.bundle.money.outstandingPayment).toBe(150_000);
  });

  it("Prevents concurrent lost updates on shared orders", async () => {
    const group = await createGroup(ctx.ali, { name: "هم‌زمان", visibility: "PUBLIC" });
    await joinPublicGroup(ctx.sara, group.id, true);
    const cur = await myOrder(ctx.ali);
    const staleVersion = cur.bundle.order.version;

    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, staleVersion);
    // Sara tries to update using the stale version -> CONFLICT!
    await expect(setItemQuantity(ctx.sara, ctx.pizzaB.id, 1, staleVersion)).rejects.toThrow();
  });

  it("Handles leaving group with owner transfer, blocking payments, and admin resolution", async () => {
    const group = await createGroup(ctx.ali, { name: "خروج", visibility: "PUBLIC" });
    await joinPublicGroup(ctx.sara, group.id, true);

    // Ali (owner) leaves -> ownership transfers to Sara
    await leaveGroup(ctx.ali);
    const gAfter = await prisma.dinnerGroup.findUnique({ where: { id: group.id } });
    expect(gAfter?.ownerId).toBe(ctx.sara.id);

    // Sara orders above her 800k budget and submits payment -> leaving is now blocked
    const cur = await myOrder(ctx.sara);
    await setItemQuantity(ctx.sara, ctx.pizzaB.id, 2, cur.bundle.order.version);
    await submitPayment(ctx.sara, 1_000_000, fakePngFile());
    await expect(leaveGroup(ctx.sara)).rejects.toThrow();

    // Admin can resolve membership with audit trail
    await adminResolveMembership(ctx.admin, ctx.sara.id, "force-leave", undefined, "هماهنگی با مدیر");
    const membershipAfter = await prisma.groupMembership.findUnique({
      where: { userId: ctx.sara.id },
    });
    expect(membershipAfter).toBeNull();
  });

  it("Handles menu unavailability and price-change policy (finalized locked, draft updated)", async () => {
    // Ali finalizes with 1 pizzaA at 500k
    const aliInit = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, aliInit.bundle.order.version);
    const aliAfter = await myOrder(ctx.ali);
    await finalizeOrder(ctx.ali, aliAfter.bundle.order.version);

    // Reza keeps a draft with 1 pizzaA at 500k
    const rezaInit = await myOrder(ctx.reza);
    await setItemQuantity(ctx.reza, ctx.pizzaA.id, 1, rezaInit.bundle.order.version);

    // Admin raises pizzaA price to 700k
    await upsertMenuItem(ctx.admin, {
      id: ctx.pizzaA.id,
      restaurantId: ctx.rest.id,
      categoryId: ctx.cat.id,
      nameFa: "پیتزا مخلوط",
      priceToman: 700_000,
      available: true,
      published: true,
      sortOrder: 0,
    });

    // Ali's FINALIZED order keeps 500k (+10% tax = 550k); Reza's DRAFT order updates to 700k (+10% tax = 770k)!
    const aliNow = await myOrder(ctx.ali);
    const rezaNow = await myOrder(ctx.reza);
    expect(aliNow.bundle.money.orderSubtotal).toBe(500_000);
    expect(aliNow.bundle.money.orderTotal).toBe(550_000);
    expect(rezaNow.bundle.money.orderSubtotal).toBe(700_000);
    expect(rezaNow.bundle.money.orderTotal).toBe(770_000);

    // Mark pizzaA unavailable -> Reza cannot finalize or increase, but CAN remove
    await toggleMenuItemAvailability(ctx.admin, ctx.pizzaA.id, false);
    await expect(
      setItemQuantity(ctx.reza, ctx.pizzaA.id, 2, rezaNow.bundle.order.version),
    ).rejects.toThrow();
    await setItemQuantity(ctx.reza, ctx.pizzaA.id, 0, rezaNow.bundle.order.version);
    const rezaCleared = await myOrder(ctx.reza);
    expect(rezaCleared.bundle.order.items.length).toBe(0);
  });

  it("Scenario F: deadline enforcement & post-deadline payment approval surfaces for admin resolution", async () => {
    // Ali orders above budget (900k + 10% tax = 990k; budget 600k -> need 390k) and submits receipt BEFORE deadline
    const init = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaB.id, 1, init.bundle.order.version);
    const pay = await submitPayment(ctx.ali, 390_000, fakePngFile());

    // Move deadline into the past (1 minute ago, after payment createdAt? Set payment createdAt 10m ago & deadline 5m ago)
    const tenMinAgo = new Date(Date.now() - 10 * 60_000);
    const fiveMinAgo = new Date(Date.now() - 5 * 60_000);
    await prisma.payment.update({ where: { id: pay.id }, data: { createdAt: tenMinAgo } });
    await prisma.eventSettings.update({
      where: { id: "default" },
      data: { orderingDeadlineAt: fiveMinAgo },
    });

    // Participant mutations now rejected
    const cur = await myOrder(ctx.ali);
    await expect(
      setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, cur.bundle.order.version),
    ).rejects.toThrow();
    await expect(
      saveOnboarding(ctx.reza, { attendance: "NOT_ATTENDING", plusOne: false, path: "later" }),
    ).rejects.toThrow();

    // Admin approves payment AFTER deadline -> flagged, NOT auto-finalized
    await reviewPayment(ctx.admin, pay.id, { approve: true, verifiedAmount: 390_000 });
    const updatedPay = await prisma.payment.findUnique({ where: { id: pay.id } });
    expect(updatedPay?.postDeadlineFlag).toBe(true);
    const aliAfterApprove = await myOrder(ctx.ali);
    expect(aliAfterApprove.bundle.status).toBe("READY_TO_FINALIZE");

    // Admin resolves and finalizes
    await resolvePostDeadlinePayment(ctx.admin, pay.id, { finalizeOrder: true });
    const aliResolved = await myOrder(ctx.ali);
    expect(aliResolved.bundle.status).toBe("FINALIZED");
  });

  it("Idempotent Telegram/CSV participant import & safe exports without credentials", async () => {
    const first = await importParticipants(
      [
        { telegramUserId: "1001", firstName: "مریم", lastName: "احمدی", telegramUsername: "maryam_a" },
        { telegramUserId: "1001", firstName: "مریم", lastName: "احمدی", telegramUsername: "maryam_a" }, // dup in batch
        { telegramUserId: "1002", firstName: "مریم", lastName: "احمدی", telegramUsername: null }, // same displayName, no tg username
      ],
      ctx.admin.id,
      "TELEGRAM",
    );
    expect(first.created).toBe(2);
    expect(first.skipped).toBe(1);

    const maryamBefore = await prisma.user.findUnique({ where: { telegramUserId: "1001" } });
    const savedHash = maryamBefore!.passwordHash;

    // Re-import must NOT duplicate or overwrite password
    const second = await importParticipants(
      [{ telegramUserId: "1001", firstName: "مریم", lastName: "احمدی", telegramUsername: "maryam_new" }],
      ctx.admin.id,
      "TELEGRAM",
    );
    expect(second.created).toBe(0);
    expect(second.updated).toBe(1);
    const maryamAfter = await prisma.user.findUnique({ where: { telegramUserId: "1001" } });
    expect(maryamAfter!.passwordHash).toBe(savedHash);
    expect(await verifyPassword(maryamAfter!.passwordHash, first.credentials[0]!.password)).toBe(true);

    // Disable user revokes sessions
    await prisma.session.create({
      data: { id: "sess-1", userId: maryamAfter!.id, expiresAt: new Date(Date.now() + 60_000) },
    });
    await updateUserByAdmin(ctx.admin, maryamAfter!.id, { accountStatus: "DISABLED" });
    expect(await prisma.session.count({ where: { userId: maryamAfter!.id } })).toBe(0);

    // Exports work in CSV & XLSX and contain no passwords
    const init = await myOrder(ctx.ali);
    await setItemQuantity(ctx.ali, ctx.pizzaA.id, 1, init.bundle.order.version);
    const aliOrd = await myOrder(ctx.ali);
    await finalizeOrder(ctx.ali, aliOrd.bundle.order.version);

    const restCsv = (await restaurantOrderExport(true, "csv")) as string;
    const restXlsx = (await restaurantOrderExport(true, "xlsx")) as Buffer;
    const detCsv = (await detailedOrderExport("csv")) as string;
    const attCsv = (await attendanceExport("csv")) as string;
    const finCsv = (await financialExport("csv")) as string;

    expect(restCsv).toContain("پیتزا مخلوط");
    expect(restCsv).toContain("مالیات بر ارزش افزوده (۱۰٪)");
    expect(restCsv).toContain("550000");
    expect(restXlsx.byteLength).toBeGreaterThan(1000);
    expect(detCsv).toContain("علی رضایی");
    expect(detCsv).toContain("550000");
    expect(attCsv).toContain("مریم احمدی");
    expect(finCsv).toContain("550000");
    expect(finCsv).not.toContain(first.credentials[0]!.password);
    expect(attCsv).not.toContain(first.credentials[0]!.password);
  });

  it("Group invite link/code join, code regeneration, and full searchable user directory", async () => {
    const privGroup = await createGroup(ctx.ali, { name: "گروه لینک‌دار", visibility: "PRIVATE" });
    expect(privGroup.inviteCode).toBeTruthy();

    // User directory lists all active users with accurate flags
    const directory = await listUsersForGroupInvite(privGroup.id);
    const aliEntry = directory.find((u) => u.id === ctx.ali.id);
    const saraEntry = directory.find((u) => u.id === ctx.sara.id);
    expect(aliEntry?.inThisGroup).toBe(true);
    expect(saraEntry?.inGroup).toBe(false);
    expect(saraEntry?.alreadyInvited).toBe(false);

    // Sara joins private group by pasting the full invite URL
    const oldCode = privGroup.inviteCode!;
    await joinGroupByInviteCode(ctx.sara, `http://localhost:3000/groups/join/${oldCode}`, true);
    const detail = await groupDetail(ctx.sara, privGroup.id);
    expect(detail.isMember).toBe(true);

    // Owner regenerates code -> old code stops working, formatted new code works for Reza
    const newCode = await regenerateInviteCode(ctx.ali, privGroup.id);
    expect(newCode).not.toBe(oldCode);
    await expect(joinGroupByInviteCode(ctx.reza, oldCode, true)).rejects.toThrow();

    const hyphenated = `${newCode.slice(0, 5)}-${newCode.slice(5)}`.toLowerCase();
    await joinGroupByInviteCode(ctx.reza, hyphenated, true);
    const detailAfter = await groupDetail(ctx.reza, privGroup.id);
    expect(detailAfter.isMember).toBe(true);
  });
});

// Keep User import used for type completeness
export type _EnsureUser = User;
