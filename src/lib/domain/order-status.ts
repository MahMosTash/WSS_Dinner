export type DerivedOrderStatus =
  | "NOT_STARTED"
  | "DRAFT"
  | "ADDITIONAL_PAYMENT_REQUIRED"
  | "PAYMENT_UNDER_REVIEW"
  | "PAYMENT_REJECTED"
  | "READY_TO_FINALIZE"
  | "FINALIZED";

export type OrderStatusInput = {
  hasItems: boolean;
  finalized: boolean;
  outstandingPayment: number;
  pendingPayments: number;
  latestRejectedWithoutNewerPending: boolean;
};

export function deriveOrderStatus(input: OrderStatusInput): DerivedOrderStatus {
  if (input.finalized) return "FINALIZED";
  if (!input.hasItems) return "NOT_STARTED";
  if (input.outstandingPayment <= 0) return "READY_TO_FINALIZE";
  if (input.pendingPayments > 0) return "PAYMENT_UNDER_REVIEW";
  if (input.latestRejectedWithoutNewerPending) return "PAYMENT_REJECTED";
  return "ADDITIONAL_PAYMENT_REQUIRED";
}

export const ORDER_STATUS_LABEL: Record<DerivedOrderStatus, string> = {
  NOT_STARTED: "هنوز سفارشی ثبت نشده",
  DRAFT: "پیش‌نویس",
  ADDITIONAL_PAYMENT_REQUIRED: "نیاز به پرداخت اضافه",
  PAYMENT_UNDER_REVIEW: "رسید در حال بررسی",
  PAYMENT_REJECTED: "رسید رد شده",
  READY_TO_FINALIZE: "آماده نهایی‌کردن",
  FINALIZED: "نهایی شده",
};
