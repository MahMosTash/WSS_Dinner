"use server";

import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  countRecentFailures,
  createSession,
  destroyAllUserSessions,
  destroySession,
  getClientIp,
  getCurrentUser,
  hashPassword,
  recordLoginAttempt,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { AppError, Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { getParticipation } from "@/server/services/participation";

const creds = z.object({
  username: z.string().trim().min(2).max(40),
  password: z.string().min(1).max(128),
});

function fail(error: unknown) {
  if (error instanceof AppError) return { error: error.message };
  console.error(error);
  return { error: "اشکال غیرمنتظره‌ای پیش آمد." };
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function safeNextPath(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  return trimmed;
}

export async function loginAction(_prev: unknown, formData: FormData) {
  const parsed = creds.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "نام کاربری و رمز عبور را وارد کنید." };
  const nextPath = safeNextPath(formData.get("next"));
  const key = parsed.data.username.toLowerCase();
  const ip = await getClientIp();
  const ipKey = ip ? `ip:${ip}` : null;

  if ((await countRecentFailures(key)) >= 8) {
    return { error: Errors.rateLimited().message };
  }
  if (ipKey && (await countRecentFailures(ipKey)) >= 25) {
    return { error: Errors.rateLimited().message };
  }

  const user = await prisma.user.findUnique({ where: { username: key } });
  if (!user) {
    await recordLoginAttempt(key, false);
    if (ipKey) await recordLoginAttempt(ipKey, false);
    return { error: "نام کاربری یا رمز عبور نادرست است." };
  }
  if (user.accountStatus === "DISABLED") {
    await recordLoginAttempt(key, false);
    if (ipKey) await recordLoginAttempt(ipKey, false);
    return { error: "حساب کاربری شما غیرفعال شده است. با برگزارکننده تماس بگیرید." };
  }
  const ok = await verifyPassword(user.passwordHash, parsed.data.password);
  if (!ok) {
    await recordLoginAttempt(key, false);
    if (ipKey) await recordLoginAttempt(ipKey, false);
    return { error: "نام کاربری یا رمز عبور نادرست است." };
  }

  await recordLoginAttempt(key, true);
  await createSession(user.id);
  await audit({ actorId: user.id, action: "auth.login", entityType: "user", entityId: user.id });

  if (user.mustChangePassword) redirect("/change-password");
  if (nextPath && nextPath !== "/login") redirect(nextPath);
  if (user.role === "ADMIN") redirect("/admin");
  const participation = await getParticipation(user.id);
  if (!participation.onboardedAt) redirect("/onboarding");
  redirect("/");
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await audit({ actorId: user.id, action: "auth.logout", entityType: "user", entityId: user.id });
  }
  await destroySession();
  redirect("/login");
}

export async function changePasswordAction(_prev: unknown, formData: FormData) {
  let userId = "";
  let role: "ADMIN" | "PARTICIPANT" = "PARTICIPANT";
  let onboarded = false;
  try {
    const user = await requireUser();
    userId = user.id;
    role = user.role;
    const current = String(formData.get("current") ?? "");
    const next = String(formData.get("next") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    if (next.length < 10) return { error: "رمز عبور جدید باید حداقل ۱۰ کاراکتر باشد." };
    if (next !== confirm) return { error: "تکرار رمز عبور با رمز جدید یکسان نیست." };
    if (next === current) return { error: "رمز جدید باید با رمز فعلی متفاوت باشد." };
    const ok = await verifyPassword(user.passwordHash, current);
    if (!ok) return { error: "رمز فعلی نادرست است." };

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(next), mustChangePassword: false },
    });
    // Rotate session and invalidate older sessions
    await destroyAllUserSessions(user.id);
    await createSession(user.id);
    await audit({
      actorId: user.id,
      action: "auth.password_change",
      entityType: "user",
      entityId: user.id,
    });
    const participation = await getParticipation(user.id);
    onboarded = Boolean(participation.onboardedAt);
  } catch (error) {
    return fail(error);
  }
  if (role === "ADMIN") redirect("/admin");
  if (!onboarded && userId) redirect("/onboarding");
  redirect("/");
}

export async function setupAdminAction(_prev: unknown, formData: FormData) {
  const ip = await getClientIp();
  const ipKey = ip ? `setup:${ip}` : "setup:local";
  if ((await countRecentFailures(ipKey)) >= 8) {
    return { error: Errors.rateLimited().message };
  }

  const secret = String(formData.get("setupSecret") ?? "").trim();
  const expected = process.env.SETUP_SECRET ?? "";
  if (!expected || !safeEqual(secret, expected)) {
    await recordLoginAttempt(ipKey, false);
    return { error: "رمز راه‌اندازی (SETUP_SECRET) نادرست است." };
  }
  const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  if (adminCount > 0) return { error: "حساب مدیر قبلاً ایجاد شده است." };

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return { error: "نام کاربری باید بین ۳ تا ۳۲ کاراکتر لاتین، عدد یا نقطه/خط‌تیره باشد." };
  }
  if (displayName.length < 2) return { error: "نام نمایشی را وارد کنید." };
  if (password.length < 12) return { error: "رمز عبور مدیر باید حداقل ۱۲ کاراکتر باشد." };
  if (confirm && password !== confirm) return { error: "تکرار رمز عبور مطابقت ندارد." };

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) return { error: "این نام کاربری قبلاً استفاده شده است." };

  const user = await prisma.user.create({
    data: {
      firstName: displayName,
      displayName,
      username,
      passwordHash: await hashPassword(password),
      mustChangePassword: false,
      role: "ADMIN",
      participation: { create: { attendance: "PENDING", onboardedAt: new Date() } },
    },
  });
  await createSession(user.id);
  await audit({
    actorId: user.id,
    action: "admin.bootstrap",
    entityType: "user",
    entityId: user.id,
  });
  redirect("/admin/settings");
}
