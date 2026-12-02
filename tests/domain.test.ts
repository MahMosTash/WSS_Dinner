import { describe, expect, it } from "vitest";
import {
  allocatedBudgetForMembers,
  attendanceCounts,
  computeFinances,
  computeOrderTax,
  computeOrderTotalWithTax,
  isFinanciallyEligible,
  sanitizeSpreadsheetCell,
  sumItemTotal,
} from "@/lib/domain/finance";
import { deriveOrderStatus } from "@/lib/domain/order-status";
import { isPastDeadline, participantMutationsAllowed } from "@/lib/domain/deadline";
import {
  generateReadablePassword,
  preferTelegramUsername,
  slugifyName,
  uniqueUsername,
} from "@/lib/domain/usernames";
import { randomBytes } from "node:crypto";

describe("Finance calculations", () => {
  it("handles order exactly equal to budget", () => {
    const snap = computeFinances({
      allocatedBudget: 600_000,
      orderTotal: 600_000,
      approvedPayments: 0,
      recordedRefunds: 0,
    });
    expect(snap.additionalRequired).toBe(0);
    expect(snap.outstandingPayment).toBe(0);
    expect(snap.remainingBudget).toBe(0);
    expect(snap.refundObligation).toBe(0);
    expect(isFinanciallyEligible(snap, true)).toBe(true);
  });

  it("handles order below budget", () => {
    const snap = computeFinances({
      allocatedBudget: 600_000,
      orderTotal: 450_000,
      approvedPayments: 0,
      recordedRefunds: 0,
    });
    expect(snap.remainingBudget).toBe(150_000);
    expect(snap.additionalRequired).toBe(0);
    expect(snap.outstandingPayment).toBe(0);
  });

  it("matches the prompt example: 4 members, 2 plus-ones, 2.9M order", () => {
    const members = [
      { attendance: "ATTENDING" as const, plusOne: true, budgetToman: 600_000 },
      { attendance: "ATTENDING" as const, plusOne: true, budgetToman: 600_000 },
      { attendance: "ATTENDING" as const, plusOne: false, budgetToman: 600_000 },
      { attendance: "ATTENDING" as const, plusOne: false, budgetToman: 600_000 },
    ];
    const counts = attendanceCounts(members);
    expect(counts).toEqual({ originalParticipants: 4, plusOnes: 2, totalAttendees: 6 });
    const budget = allocatedBudgetForMembers(members);
    expect(budget).toBe(2_400_000);

    const snap = computeFinances({
      allocatedBudget: budget,
      orderTotal: 2_900_000,
      approvedPayments: 0,
      recordedRefunds: 0,
    });
    expect(snap.additionalRequired).toBe(500_000);
    expect(snap.outstandingPayment).toBe(500_000);
    expect(isFinanciallyEligible(snap, true)).toBe(false);
  });

  it("excludes NOT_ATTENDING and PENDING members from budget and counts", () => {
    const members = [
      { attendance: "ATTENDING" as const, plusOne: true, budgetToman: 800_000 },
      { attendance: "PENDING" as const, plusOne: false, budgetToman: 600_000 },
      { attendance: "NOT_ATTENDING" as const, plusOne: true, budgetToman: 1_000_000 },
    ];
    expect(allocatedBudgetForMembers(members)).toBe(800_000);
    expect(attendanceCounts(members)).toEqual({
      originalParticipants: 1,
      plusOnes: 1,
      totalAttendees: 2,
    });
  });

  it("handles partial payments, overpayment, and recorded refunds without double subtraction", () => {
    // Paid 500k on 2.9M order with 2.4M budget, then lowered order to 2.6M -> 300k overpayment
    const over = computeFinances({
      allocatedBudget: 2_400_000,
      orderTotal: 2_600_000,
      approvedPayments: 500_000,
      recordedRefunds: 0,
    });
    expect(over.additionalRequired).toBe(200_000);
    expect(over.outstandingPayment).toBe(0);
    expect(over.overpayment).toBe(300_000);
    expect(over.refundObligation).toBe(300_000);

    // Admin records a 100k refund -> obligation must drop to 200k (not 100k!)
    const partialRefund = computeFinances({
      allocatedBudget: 2_400_000,
      orderTotal: 2_600_000,
      approvedPayments: 500_000,
      recordedRefunds: 100_000,
    });
    expect(partialRefund.approvedCredit).toBe(400_000);
    expect(partialRefund.refundObligation).toBe(200_000);
  });

  it("rejects non-integer or negative amounts", () => {
    expect(() =>
      computeFinances({
        allocatedBudget: 100.5,
        orderTotal: 0,
        approvedPayments: 0,
        recordedRefunds: 0,
      }),
    ).toThrow();
    expect(() => sumItemTotal([{ quantity: -1, unitPriceToman: 100 }])).toThrow();
    expect(() =>
      computeFinances({
        allocatedBudget: 600_000,
        orderSubtotal: 500_000,
        orderTax: 50_000,
        orderTotal: 500_000,
        approvedPayments: 0,
        recordedRefunds: 0,
      }),
    ).toThrow();
  });

  it("computes exact integer 10% tax and 1.1x final total", () => {
    expect(computeOrderTotalWithTax(0)).toEqual({ subtotal: 0, tax: 0, total: 0 });
    expect(computeOrderTotalWithTax(500_000)).toEqual({
      subtotal: 500_000,
      tax: 50_000,
      total: 550_000,
    });
    expect(computeOrderTotalWithTax(1_145_000)).toEqual({
      subtotal: 1_145_000,
      tax: 114_500,
      total: 1_259_500,
    });
    expect(computeOrderTotalWithTax(94_830)).toEqual({
      subtotal: 94_830,
      tax: 9_483,
      total: 104_313,
    });
    expect(computeOrderTotalWithTax(38_285)).toEqual({
      subtotal: 38_285,
      tax: 3_829,
      total: 42_114,
    });
    expect(() => computeOrderTax(-10)).toThrow();
  });
});

describe("Order status derivation", () => {
  it("derives each lifecycle state accurately", () => {
    expect(
      deriveOrderStatus({
        hasItems: false,
        finalized: false,
        outstandingPayment: 0,
        pendingPayments: 0,
        latestRejectedWithoutNewerPending: false,
      }),
    ).toBe("NOT_STARTED");

    expect(
      deriveOrderStatus({
        hasItems: true,
        finalized: false,
        outstandingPayment: 100_000,
        pendingPayments: 1,
        latestRejectedWithoutNewerPending: false,
      }),
    ).toBe("PAYMENT_UNDER_REVIEW");

    expect(
      deriveOrderStatus({
        hasItems: true,
        finalized: false,
        outstandingPayment: 100_000,
        pendingPayments: 0,
        latestRejectedWithoutNewerPending: true,
      }),
    ).toBe("PAYMENT_REJECTED");

    expect(
      deriveOrderStatus({
        hasItems: true,
        finalized: false,
        outstandingPayment: 100_000,
        pendingPayments: 0,
        latestRejectedWithoutNewerPending: false,
      }),
    ).toBe("ADDITIONAL_PAYMENT_REQUIRED");

    expect(
      deriveOrderStatus({
        hasItems: true,
        finalized: false,
        outstandingPayment: 0,
        pendingPayments: 0,
        latestRejectedWithoutNewerPending: false,
      }),
    ).toBe("READY_TO_FINALIZE");

    expect(
      deriveOrderStatus({
        hasItems: true,
        finalized: true,
        outstandingPayment: 0,
        pendingPayments: 0,
        latestRejectedWithoutNewerPending: false,
      }),
    ).toBe("FINALIZED");
  });
});

describe("Deadline & permissions", () => {
  const deadline = new Date("2026-12-01T20:00:00+03:30");

  it("blocks participants at/after deadline or when ordering is paused", () => {
    expect(isPastDeadline(new Date("2026-12-01T19:59:59+03:30"), deadline)).toBe(false);
    expect(isPastDeadline(new Date("2026-12-01T20:00:00+03:30"), deadline)).toBe(true);
    expect(
      participantMutationsAllowed({
        now: new Date("2026-12-01T19:00:00+03:30"),
        deadline,
        orderingOpen: false,
        isAdmin: false,
      }),
    ).toBe(false);
    expect(
      participantMutationsAllowed({
        now: new Date("2026-12-02T00:00:00+03:30"),
        deadline,
        orderingOpen: true,
        isAdmin: false,
      }),
    ).toBe(false);
    expect(
      participantMutationsAllowed({
        now: new Date("2026-12-02T00:00:00+03:30"),
        deadline,
        orderingOpen: false,
        isAdmin: true,
      }),
    ).toBe(true);
  });
});

describe("Usernames, passwords & CSV safety", () => {
  it("transliterates Persian names and deduplicates collisions", () => {
    expect(preferTelegramUsername("@Ali_Sharif")).toBe("ali_sharif");
    expect(preferTelegramUsername("ab")).toBeNull();
    const base = slugifyName("سارا", "محمدی");
    expect(base).toBe("sara.mhmmdy".replace("mhmmdy", "mhmdy"));
    const taken = new Set(["ali", "ali_2"]);
    expect(uniqueUsername("ali", taken)).toBe("ali_3");
  });

  it("generates random readable passwords", () => {
    const p1 = generateReadablePassword(randomBytes(16));
    const p2 = generateReadablePassword(randomBytes(16));
    expect(p1).not.toBe(p2);
    expect(p1.length).toBe(14); // 4-4-4
  });

  it("neutralizes spreadsheet formula injection", () => {
    expect(sanitizeSpreadsheetCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(sanitizeSpreadsheetCell("@admin")).toBe("'@admin");
    expect(sanitizeSpreadsheetCell("پیتزا مخلوط")).toBe("پیتزا مخلوط");
  });
});
