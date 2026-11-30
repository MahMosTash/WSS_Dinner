import { MEYKHOSH_SOURCE } from "@/lib/data/meykhosh-menu";

/**
 * Default event configuration for the WSS dinner.
 * Applied when initializing a fresh database; administrators can still
 * edit every field at any time from /admin/settings.
 */
export const DEFAULT_EVENT_SETTINGS = {
  title: "شام عوامل WSS",
  eventAt: new Date("2026-12-10T15:30:00.000Z"),
  location: `رستوران ${MEYKHOSH_SOURCE.restaurant} — شعبه ${MEYKHOSH_SOURCE.branch} (${MEYKHOSH_SOURCE.address})`,
  defaultBudgetToman: 1_550_000,
  groupSizeLimit: null as number | null,
  orderingDeadlineAt: new Date("2026-12-08T20:29:00.000Z"),
  bankCardNumber: "6219861893376565",
  bankSheba: null as string | null,
  bankAccountHolder: "مهدیار مستشارهریس",
  bankName: "بلو بانک",
  announcement: null as string | null,
  orderingOpen: false,
  timezone: "Asia/Tehran",
} as const;
