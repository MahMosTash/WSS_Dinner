"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { saveOnboarding, updateAttendance } from "@/server/services/participation";
import {
  cancelInvitation,
  createGroup,
  inviteToGroup,
  joinGroupByInviteCode,
  joinPublicGroup,
  leaveGroup,
  regenerateInviteCode,
  respondInvitation,
  transferOwnership,
} from "@/server/services/groups";
import { finalizeOrder, setItemQuantity } from "@/server/services/orders";
import { submitPayment } from "@/server/services/payments";
import { parseTomanInput } from "@/lib/format";
import type { Attendance } from "@prisma/client";

function fail(error: unknown) {
  if (error instanceof AppError) return { error: error.message };
  console.error(error);
  return { error: "اشکال غیرمنتظره‌ای پیش آمد." };
}

function revalidateParticipantViews(groupId?: string) {
  revalidatePath("/");
  revalidatePath("/menu");
  revalidatePath("/order");
  revalidatePath("/order/pay");
  revalidatePath("/groups");
  revalidatePath("/profile");
  revalidatePath("/notifications");
  if (groupId) revalidatePath(`/groups/${groupId}`);
}

export async function onboardingAction(_prev: unknown, formData: FormData) {
  let dest = "/";
  try {
    const user = await requireUser();
    const attendance = String(formData.get("attendance")) as Attendance;
    const plusOne = formData.get("plusOne") === "yes";
    const path = String(formData.get("path") ?? "later") as "solo" | "create" | "join" | "later";
    if (!["PENDING", "ATTENDING", "NOT_ATTENDING"].includes(attendance)) {
      return { error: "وضعیت حضور نامعتبر است." };
    }
    await saveOnboarding(user, { attendance, plusOne, path });
    revalidateParticipantViews();
    if (attendance === "ATTENDING") {
      if (path === "create") dest = "/groups?new=1";
      else if (path === "join") dest = "/groups";
      else if (path === "solo") dest = "/menu";
    }
  } catch (error) {
    return fail(error);
  }
  redirect(dest);
}

export async function attendanceAction(_prev: unknown, formData: FormData) {
  try {
    const user = await requireUser();
    const attendance = String(formData.get("attendance")) as Attendance;
    if (!["PENDING", "ATTENDING", "NOT_ATTENDING"].includes(attendance)) {
      return { error: "وضعیت حضور نامعتبر است." };
    }
    await updateAttendance(user, attendance, formData.get("plusOne") === "yes");
    revalidateParticipantViews();
    return { ok: true as const, message: "وضعیت حضور ذخیره شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function createGroupAction(_prev: unknown, formData: FormData) {
  let groupId = "";
  try {
    const user = await requireUser();
    const group = await createGroup(user, {
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      visibility: formData.get("visibility") === "PUBLIC" ? "PUBLIC" : "PRIVATE",
    });
    groupId = group.id;
    revalidateParticipantViews(group.id);
  } catch (error) {
    return fail(error);
  }
  redirect(`/groups/${groupId}`);
}

export async function joinGroupAction(groupId: string, confirmMerge: boolean) {
  try {
    const user = await requireUser();
    await joinPublicGroup(user, groupId, confirmMerge);
    revalidateParticipantViews(groupId);
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function leaveGroupAction() {
  try {
    const user = await requireUser();
    await leaveGroup(user);
    revalidateParticipantViews();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function inviteAction(_prev: unknown, formData: FormData) {
  try {
    const user = await requireUser();
    const inviteeId = String(formData.get("inviteeId") ?? "").trim();
    let invitee = inviteeId
      ? await prisma.user.findUnique({ where: { id: inviteeId } })
      : null;

    if (!invitee) {
      const raw = String(formData.get("username") ?? "").trim().replace(/^@/, "");
      const lower = raw.toLowerCase();
      if (!raw) return { error: "کاربر مورد نظر را انتخاب کنید." };
      invitee = await prisma.user.findFirst({
        where: {
          accountStatus: "ACTIVE",
          OR: [{ username: lower }, { telegramUsername: lower }, { telegramUsername: raw }],
        },
      });
    }
    if (!invitee) return { error: "این شرکت‌کننده در فهرست شام پیدا نشد." };
    await inviteToGroup(user, invitee.id);
    revalidateParticipantViews();
    return { ok: true as const, message: `دعوت‌نامه برای ${invitee.displayName} ارسال شد.` };
  } catch (error) {
    return fail(error);
  }
}

export async function inviteUserByIdAction(inviteeId: string) {
  try {
    const user = await requireUser();
    const invitee = await prisma.user.findUnique({ where: { id: inviteeId } });
    if (!invitee) return { error: "این شرکت‌کننده پیدا نشد." };
    await inviteToGroup(user, invitee.id);
    revalidateParticipantViews();
    return { ok: true as const, message: `دعوت‌نامه برای ${invitee.displayName} ارسال شد.` };
  } catch (error) {
    return fail(error);
  }
}

export async function joinByInviteCodeAction(code: string, confirmMerge: boolean) {
  try {
    const user = await requireUser();
    const group = await joinGroupByInviteCode(user, code, confirmMerge);
    revalidateParticipantViews(group.id);
    return { ok: true as const, groupId: group.id };
  } catch (error) {
    return fail(error);
  }
}

export async function regenerateInviteCodeAction(groupId: string) {
  try {
    const user = await requireUser();
    const code = await regenerateInviteCode(user, groupId);
    revalidateParticipantViews(groupId);
    return { ok: true as const, code };
  } catch (error) {
    return fail(error);
  }
}

export async function respondInviteAction(id: string, accept: boolean, confirmMerge: boolean) {
  try {
    const user = await requireUser();
    await respondInvitation(user, id, accept, confirmMerge);
    revalidateParticipantViews();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function cancelInviteAction(id: string) {
  try {
    const user = await requireUser();
    await cancelInvitation(user, id);
    revalidateParticipantViews();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function transferAction(_prev: unknown, formData: FormData) {
  try {
    const user = await requireUser();
    const groupId = String(formData.get("groupId") ?? "");
    const nextOwnerId = String(formData.get("nextOwnerId") ?? "");
    await transferOwnership(user, groupId, nextOwnerId);
    revalidateParticipantViews(groupId);
    return { ok: true as const, message: "مالکیت گروه منتقل شد." };
  } catch (error) {
    return fail(error);
  }
}

export async function quantityAction(menuItemId: string, quantity: number, version: number) {
  try {
    const user = await requireUser();
    const updated = await setItemQuantity(user, menuItemId, quantity, version);
    revalidateParticipantViews();
    return { ok: true as const, version: updated?.order.version ?? version + 1 };
  } catch (error) {
    return fail(error);
  }
}

export async function finalizeAction(version: number) {
  try {
    const user = await requireUser();
    await finalizeOrder(user, version);
    revalidateParticipantViews();
    return { ok: true as const };
  } catch (error) {
    return fail(error);
  }
}

export async function payAction(_prev: unknown, formData: FormData) {
  try {
    const user = await requireUser();
    const amount = parseTomanInput(String(formData.get("amount") ?? ""));
    const file = formData.get("receipt");
    if (!(file instanceof File) || file.size === 0) {
      return { error: "تصویر یا فایل PDF رسید را انتخاب کنید." };
    }
    await submitPayment(user, amount, file);
    revalidateParticipantViews();
  } catch (error) {
    return fail(error);
  }
  redirect("/order");
}

export async function markNotificationsReadAction() {
  const user = await requireUser();
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/");
  revalidatePath("/notifications");
}
