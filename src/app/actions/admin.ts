"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { fromTehranDateTimeLocal, parseTomanInput } from "@/lib/format";
import {
  createManualParticipant,
  resetPasswordByAdmin,
  updateEventSettings,
  updateUserByAdmin,
} from "@/server/services/admin";
import {
  archiveCategory,
  archiveMenuItem,
  createRestaurant,
  importMenuCsv,
  seedMeykhoshIfNeeded,
  setRestaurantPublished,
  toggleMenuItemAvailability,
  updateRestaurantMeta,
  upsertCategory,
  upsertMenuItem,
} from "@/server/services/menu";
import {
  recordRefund,
  resolvePostDeadlinePayment,
  reviewPayment,
} from "@/server/services/payments";
import { adminCorrectItem, adminSetFinalized } from "@/server/services/orders";
import { adminResolveMembership, transferOwnership } from "@/server/services/groups";
import {
  importParticipants,
  parseParticipantCsv,
  writeCredentialExport,
} from "@/server/services/import";
import type { AccountStatus } from "@prisma/client";

function fail(error: unknown) {
  if (error instanceof AppError) return { error: error.message };
  console.error(error);
  return { error: "اشکال غیرمنتظره‌ای پیش آمد." };
}

function revalidateAdmin() {
  revalidatePath("/admin");
  revalidatePath("/admin/participants");
  revalidatePath("/admin/groups");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/menu");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/audit");
  revalidatePath("/");
  revalidatePath("/menu");
  revalidatePath("/order");
}

export async function saveSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const rawBudget = String(formData.get("defaultBudgetToman") ?? "").trim();
    const rawLimit = String(formData.get("groupSizeLimit") ?? "").trim();
    const defaultBudgetToman = rawBudget ? parseTomanInput(rawBudget) : null;
    const groupSizeLimit = rawLimit ? parseTomanInput(rawLimit) : null;
    if (rawBudget && Number.isNaN(defaultBudgetToman)) {
      return { error: "مبلغ بودجه پیش‌فرض نامعتبر است." };
    }
    if (rawLimit && Number.isNaN(groupSizeLimit)) {
      return { error: "محدودیت تعداد اعضای گروه نامعتبر است." };
    }
    await updateEventSettings(admin, {
      title: String(formData.get("title") ?? ""),
      eventAt: fromTehranDateTimeLocal(String(formData.get("eventAt") ?? "")),
      location: String(formData.get("location") ?? "") || null,
      restaurantId: String(formData.get("restaurantId") ?? "") || null,
      defaultBudgetToman,
      groupSizeLimit,
      orderingDeadlineAt: fromTehranDateTimeLocal(String(formData.get("orderingDeadlineAt") ?? "")),
      bankCardNumber: String(formData.get("bankCardNumber") ?? "") || null,
      bankSheba: String(formData.get("bankSheba") ?? "") || null,
      bankAccountHolder: String(formData.get("bankAccountHolder") ?? "") || null,
      bankName: String(formData.get("bankName") ?? "") || null,
      announcement: String(formData.get("announcement") ?? "") || null,
      orderingOpen: formData.get("orderingOpen") === "on",
    });
    revalidateAdmin();
    return { ok: true as const, message: "تنظیمات رویداد ذخیره شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function createManualUserAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const rawBudget = String(formData.get("assignedBudgetToman") ?? "").trim();
    const assignedBudgetToman = rawBudget ? parseTomanInput(rawBudget) : null;
    if (rawBudget && Number.isNaN(assignedBudgetToman)) {
      return { error: "بودجه اختصاصی نامعتبر است." };
    }
    const res = await createManualParticipant(admin, {
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? "") || null,
      displayName: String(formData.get("displayName") ?? "") || null,
      username: String(formData.get("username") ?? "") || null,
      telegramUsername: String(formData.get("telegramUsername") ?? "") || null,
      assignedBudgetToman,
    });
    revalidateAdmin();
    return {
      ok: true as const,
      created: {
        displayName: res.user.displayName,
        username: res.user.username,
        temporaryPassword: res.temporaryPassword,
      },
    };
  } catch (error) {
    return fail(error);
  }
}

export async function importParticipantsCsvAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const file = formData.get("csvFile");
    let text = String(formData.get("csvText") ?? "");
    if (file instanceof File && file.size > 0) {
      text = await file.text();
    }
    const rows = parseParticipantCsv(text);
    if (rows.length === 0) return { error: "هیچ ردیف معتبری در فایل CSV پیدا نشد." };
    const result = await importParticipants(rows, admin.id, "CSV");
    const exportPath = await writeCredentialExport(result.credentials);
    revalidateAdmin();
    return {
      ok: true as const,
      summary: {
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        exportPath,
      },
    };
  } catch (error) {
    return fail(error);
  }
}

export async function updateUserAdminAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const userId = String(formData.get("userId") ?? "");
    const displayName = String(formData.get("displayName") ?? "").trim();
    const rawBudget = String(formData.get("assignedBudgetToman") ?? "").trim();
    const assignedBudgetToman = rawBudget === "" ? null : parseTomanInput(rawBudget);
    if (rawBudget !== "" && Number.isNaN(assignedBudgetToman)) {
      return { error: "مبلغ بودجه اختصاصی نامعتبر است." };
    }
    const accountStatus = String(formData.get("accountStatus") ?? "ACTIVE") as AccountStatus;
    await updateUserByAdmin(admin, userId, {
      displayName: displayName || undefined,
      assignedBudgetToman,
      accountStatus,
    });
    revalidateAdmin();
    return { ok: true as const, message: "اطلاعات کاربر به‌روز شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function resetUserPasswordAction(userId: string) {
  try {
    const admin = await requireAdmin();
    const res = await resetPasswordByAdmin(admin, userId);
    revalidateAdmin();
    return { ok: true as const, reset: res };
  } catch (error) {
    return fail(error);
  }
}

export async function reviewPaymentAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const paymentId = String(formData.get("paymentId") ?? "");
    const decision = String(formData.get("decision") ?? "");
    if (decision === "approve") {
      const verifiedAmount = parseTomanInput(String(formData.get("verifiedAmount") ?? ""));
      if (Number.isNaN(verifiedAmount)) return { error: "مبلغ تأییدشده نامعتبر است." };
      await reviewPayment(admin, paymentId, { approve: true, verifiedAmount });
    } else if (decision === "reject") {
      const reason = String(formData.get("reason") ?? "");
      await reviewPayment(admin, paymentId, { approve: false, reason });
    } else {
      return { error: "عملیات نامعتبر است." };
    }
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function resolvePostDeadlineAction(
  paymentId: string,
  finalizeOrderFlag: boolean,
  note?: string,
) {
  try {
    const admin = await requireAdmin();
    await resolvePostDeadlinePayment(admin, paymentId, { finalizeOrder: finalizeOrderFlag, note });
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function recordRefundAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const orderId = String(formData.get("orderId") ?? "");
    const amount = parseTomanInput(String(formData.get("amountToman") ?? ""));
    const note = String(formData.get("note") ?? "");
    if (Number.isNaN(amount)) return { error: "مبلغ بازپرداخت نامعتبر است." };
    await recordRefund(admin, orderId, amount, note);
    revalidateAdmin();
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true as const, message: "بازپرداخت ثبت شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminCorrectOrderItemAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const orderId = String(formData.get("orderId") ?? "");
    const menuItemId = String(formData.get("menuItemId") ?? "");
    const quantity = Number(formData.get("quantity") ?? 0);
    const note = String(formData.get("note") ?? "");
    await adminCorrectItem(admin, orderId, menuItemId, quantity, note);
    revalidateAdmin();
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true as const, message: "سفارش اصلاح شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminFinalizeOrderAction(orderId: string, finalize: boolean, note?: string) {
  try {
    const admin = await requireAdmin();
    await adminSetFinalized(admin, orderId, finalize, note);
    revalidateAdmin();
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function adminResolveMembershipAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const userId = String(formData.get("userId") ?? "");
    const action = String(formData.get("action") ?? "") as "force-leave" | "force-join";
    const groupId = String(formData.get("groupId") ?? "") || undefined;
    const reason = String(formData.get("reason") ?? "") || undefined;
    await adminResolveMembership(admin, userId, action, groupId, reason);
    revalidateAdmin();
    return { ok: true as const, message: "عضویت گروه به‌روز شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function adminTransferGroupOwnerAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const groupId = String(formData.get("groupId") ?? "");
    const nextOwnerId = String(formData.get("nextOwnerId") ?? "");
    await transferOwnership(admin, groupId, nextOwnerId);
    revalidateAdmin();
    return { ok: true as const, message: "مالکیت گروه منتقل شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function createRestaurantAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    await createRestaurant(admin, {
      name: String(formData.get("name") ?? ""),
      branch: String(formData.get("branch") ?? "") || undefined,
      notes: String(formData.get("notes") ?? "") || undefined,
    });
    revalidateAdmin();
    return { ok: true as const, message: "رستوران جدید ایجاد شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function seedMeykhoshAction() {
  try {
    await requireAdmin();
    await seedMeykhoshIfNeeded();
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function verifyRestaurantPricesAction(restaurantId: string, verified: boolean) {
  try {
    const admin = await requireAdmin();
    await updateRestaurantMeta(admin, restaurantId, { pricesVerified: verified });
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function publishRestaurantMenuAction(restaurantId: string, published: boolean) {
  try {
    const admin = await requireAdmin();
    await setRestaurantPublished(admin, restaurantId, published);
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function upsertCategoryAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    await upsertCategory(admin, {
      id: String(formData.get("id") ?? "") || undefined,
      restaurantId: String(formData.get("restaurantId") ?? ""),
      name: String(formData.get("name") ?? ""),
      sortOrder: formData.get("sortOrder") ? Number(formData.get("sortOrder")) : undefined,
    });
    revalidateAdmin();
    return { ok: true as const, message: "دسته‌بندی ذخیره شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function archiveCategoryAction(categoryId: string) {
  try {
    const admin = await requireAdmin();
    await archiveCategory(admin, categoryId);
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function upsertMenuItemAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const priceToman = parseTomanInput(String(formData.get("priceToman") ?? ""));
    if (Number.isNaN(priceToman)) return { error: "قیمت نامعتبر است." };
    await upsertMenuItem(admin, {
      id: String(formData.get("id") ?? "") || undefined,
      restaurantId: String(formData.get("restaurantId") ?? ""),
      categoryId: String(formData.get("categoryId") ?? ""),
      nameFa: String(formData.get("nameFa") ?? ""),
      nameEn: String(formData.get("nameEn") ?? "") || undefined,
      description: String(formData.get("description") ?? "") || undefined,
      priceToman,
      available: formData.get("available") === "on",
      published: formData.get("published") === "on",
      sortOrder: Number(formData.get("sortOrder") ?? 0) || 0,
    });
    revalidateAdmin();
    return { ok: true as const, message: "آیتم منو ذخیره شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function toggleMenuItemAvailabilityAction(itemId: string, available: boolean) {
  try {
    const admin = await requireAdmin();
    await toggleMenuItemAvailability(admin, itemId, available);
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function archiveMenuItemAction(itemId: string) {
  try {
    const admin = await requireAdmin();
    await archiveMenuItem(admin, itemId);
    revalidateAdmin();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function importMenuCsvAction(_prev: unknown, formData: FormData) {
  try {
    const admin = await requireAdmin();
    const restaurantId = String(formData.get("restaurantId") ?? "");
    const file = formData.get("csvFile");
    let text = String(formData.get("csvText") ?? "");
    if (file instanceof File && file.size > 0) {
      text = await file.text();
    }
    const res = await importMenuCsv(admin, restaurantId, text);
    revalidateAdmin();
    return { ok: true as const, message: `${res.created} آیتم به صورت پیش‌نویس وارد شد.` };
  } catch (error) {
    return fail(error);
  }
}
