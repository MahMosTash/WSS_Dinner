export type MoneyInput = {
  allocatedBudget: number;
  orderTotal: number;
  approvedPayments: number;
  recordedRefunds: number;
};

export type MoneySnapshot = {
  allocatedBudget: number;
  orderTotal: number;
  additionalRequired: number;
  approvedCredit: number;
  outstandingPayment: number;
  remainingBudget: number;
  overpayment: number;
  refundObligation: number;
};

function assertNonNegativeInt(name: string, value: number) {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer toman amount`);
  }
}

export function computeFinances(input: MoneyInput): MoneySnapshot {
  assertNonNegativeInt("allocatedBudget", input.allocatedBudget);
  assertNonNegativeInt("orderTotal", input.orderTotal);
  assertNonNegativeInt("approvedPayments", input.approvedPayments);
  assertNonNegativeInt("recordedRefunds", input.recordedRefunds);

  const additionalRequired = Math.max(0, input.orderTotal - input.allocatedBudget);
  const approvedCredit = Math.max(0, input.approvedPayments - input.recordedRefunds);
  const outstandingPayment = Math.max(0, additionalRequired - approvedCredit);
  const remainingBudget = Math.max(0, input.allocatedBudget - input.orderTotal);
  const overpayment = Math.max(0, approvedCredit - additionalRequired);

  return {
    allocatedBudget: input.allocatedBudget,
    orderTotal: input.orderTotal,
    additionalRequired,
    approvedCredit,
    outstandingPayment,
    remainingBudget,
    overpayment,
    refundObligation: overpayment,
  };
}

export function sumItemTotal(items: { quantity: number; unitPriceToman: number }[]): number {
  let total = 0;
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new Error("quantity must be a non-negative integer");
    }
    if (!Number.isInteger(item.unitPriceToman) || item.unitPriceToman < 0) {
      throw new Error("unitPriceToman must be a non-negative integer");
    }
    total += item.quantity * item.unitPriceToman;
  }
  return total;
}

export function allocatedBudgetForMembers(
  members: { attendance: "PENDING" | "ATTENDING" | "NOT_ATTENDING"; budgetToman: number }[],
): number {
  return members
    .filter((member) => member.attendance === "ATTENDING")
    .reduce((sum, member) => {
      assertNonNegativeInt("budgetToman", member.budgetToman);
      return sum + member.budgetToman;
    }, 0);
}

export function attendanceCounts(
  members: { attendance: "PENDING" | "ATTENDING" | "NOT_ATTENDING"; plusOne: boolean }[],
) {
  const original = members.filter((m) => m.attendance === "ATTENDING").length;
  const plusOnes = members.filter((m) => m.attendance === "ATTENDING" && m.plusOne).length;
  return {
    originalParticipants: original,
    plusOnes,
    totalAttendees: original + plusOnes,
  };
}

export function isFinanciallyEligible(snapshot: MoneySnapshot, hasItems: boolean): boolean {
  return hasItems && snapshot.outstandingPayment === 0;
}

export function sanitizeSpreadsheetCell(value: string): string {
  const trimmed = value.replace(/[\u0000-\u001F]/g, " ").trim();
  if (/^[=+\-@]/.test(trimmed) || trimmed.startsWith("\t")) {
    return `'${trimmed}`;
  }
  return trimmed;
}
