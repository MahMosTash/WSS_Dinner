import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";

function resolveSqliteUrl(): string {
  const raw = process.env.DATABASE_URL ?? "file:./private/wss-dinner.db";
  if (raw === ":memory:" || raw === "file::memory:") return ":memory:";
  const stripped = raw.startsWith("file:") ? raw.slice("file:".length) : raw;
  const absolute = path.isAbsolute(stripped)
    ? stripped
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), stripped);
  mkdirSync(path.dirname(absolute), { recursive: true, mode: 0o700 });
  return `file:${absolute}`;
}

function createPrismaClient() {
  const url = resolveSqliteUrl();
  const adapter = new PrismaBetterSqlite3({ url });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaUrl?: string;
};

function getPrisma(): PrismaClient {
  const currentUrl = process.env.DATABASE_URL ?? "file:./private/wss-dinner.db";
  if (!globalForPrisma.prisma || globalForPrisma.prismaUrl !== currentUrl) {
    globalForPrisma.prisma = createPrismaClient();
    globalForPrisma.prismaUrl = currentUrl;
  }
  return globalForPrisma.prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getPrisma();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export function resetPrismaForTests() {
  if (globalForPrisma.prisma) {
    void globalForPrisma.prisma.$disconnect().catch(() => {});
  }
  globalForPrisma.prisma = undefined;
  globalForPrisma.prismaUrl = undefined;
}
