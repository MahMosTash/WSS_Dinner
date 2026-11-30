import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { DEFAULT_EVENT_SETTINGS } from "@/lib/data/default-settings";
import type { User } from "@prisma/client";

export async function getSettings() {
  const settings = await prisma.eventSettings.findUnique({ where: { id: "default" } });
  if (!settings) {
    return prisma.eventSettings.create({
      data: {
        id: "default",
        title: DEFAULT_EVENT_SETTINGS.title,
        eventAt: DEFAULT_EVENT_SETTINGS.eventAt,
        location: DEFAULT_EVENT_SETTINGS.location,
        defaultBudgetToman: DEFAULT_EVENT_SETTINGS.defaultBudgetToman,
        groupSizeLimit: DEFAULT_EVENT_SETTINGS.groupSizeLimit,
        orderingDeadlineAt: DEFAULT_EVENT_SETTINGS.orderingDeadlineAt,
        bankCardNumber: DEFAULT_EVENT_SETTINGS.bankCardNumber,
        bankSheba: DEFAULT_EVENT_SETTINGS.bankSheba,
        bankAccountHolder: DEFAULT_EVENT_SETTINGS.bankAccountHolder,
        bankName: DEFAULT_EVENT_SETTINGS.bankName,
        announcement: DEFAULT_EVENT_SETTINGS.announcement,
        orderingOpen: DEFAULT_EVENT_SETTINGS.orderingOpen,
        timezone: DEFAULT_EVENT_SETTINGS.timezone,
      },
    });
  }
  return settings;
}

export async function assertParticipantWritable(user: User, now = new Date()) {
  if (user.role === "ADMIN") return getSettings();
  const settings = await getSettings();
  if (
    !participantMutationsAllowed({
      now,
      deadline: settings.orderingDeadlineAt,
      orderingOpen: settings.orderingOpen,
      isAdmin: false,
    })
  ) {
    throw Errors.locked(
      settings.orderingOpen
        ? "مهلت ثبت و ویرایش سفارش به پایان رسیده است."
        : "ثبت سفارش در حال حاضر توسط برگزارکننده متوقف است.",
    );
  }
  return settings;
}

export function effectiveBudget(
  user: { assignedBudgetToman: number | null },
  defaultBudget: number | null,
) {
  if (user.assignedBudgetToman != null) return user.assignedBudgetToman;
  if (defaultBudget == null) return 0;
  return defaultBudget;
}

export async function assertConfigReadyForOrdering() {
  const settings = await getSettings();
  const missing: string[] = [];
  if (settings.defaultBudgetToman == null) missing.push("بودجه پیش‌فرض هر نفر");
  if (!settings.restaurantId) missing.push("رستوران و منو");
  if (!settings.orderingDeadlineAt) missing.push("مهلت ثبت سفارش");
  if (!settings.bankCardNumber || !settings.bankAccountHolder) missing.push("اطلاعات کارت بانکی");
  return { settings, missing };
}
