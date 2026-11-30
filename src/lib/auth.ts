import { cookies, headers } from "next/headers";
import { io } from "next/cache";
import { hash, verify } from "@node-rs/argon2";
import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import type { AccountStatus, Role, User } from "@prisma/client";

export const SESSION_COOKIE = "wss_session";
const SESSION_DAYS = 14;
const ARGON = {
  memoryCost: 19456,
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
};

export async function hashPassword(password: string) {
  return hash(password, ARGON);
}

export async function verifyPassword(passwordHash: string, password: string) {
  return verify(passwordHash, password, ARGON);
}

export function newSessionId() {
  return randomBytes(32).toString("hex");
}

function cookieSecureFlag() {
  return process.env.COOKIE_SECURE === "true";
}

export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip")?.trim() ?? null;
}

export async function createSession(userId: string) {
  const id = newSessionId();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip")?.trim() ?? null;
  await prisma.session.create({
    data: {
      id,
      userId,
      expiresAt,
      ip,
      userAgent: h.get("user-agent")?.slice(0, 240) ?? null,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecureFlag(),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { id: token } });
  }
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllUserSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } });
}

export type AuthUser = User;

export async function getCurrentUser(): Promise<AuthUser | null> {
  await io();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { id: token },
    include: { user: true },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (session.user.accountStatus === "DISABLED") return null;
  return session.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw Errors.unauthorized();
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw Errors.forbidden();
  return user;
}

export async function countRecentFailures(identifier: string) {
  const since = new Date(Date.now() - 15 * 60 * 1000);
  return prisma.loginAttempt.count({
    where: { identifier, success: false, createdAt: { gte: since } },
  });
}

export async function recordLoginAttempt(identifier: string, success: boolean) {
  await prisma.loginAttempt.create({ data: { identifier, success } });
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return;
  try {
    const parsed = new URL(origin);
    if (parsed.host !== host) {
      throw Errors.forbidden();
    }
  } catch {
    throw Errors.forbidden();
  }
}

export function generateSetupNonce() {
  return randomUUID();
}

export type PublicUser = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  telegramUsername: string | null;
};

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    accountStatus: user.accountStatus,
    mustChangePassword: user.mustChangePassword,
    telegramUsername: user.telegramUsername,
  };
}
