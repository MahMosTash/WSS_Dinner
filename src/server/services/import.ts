import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import {
  generateReadablePassword,
  preferTelegramUsername,
  slugifyName,
  uniqueUsername,
} from "@/lib/domain/usernames";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export type IncomingParticipant = {
  telegramUserId?: string | null;
  telegramUsername?: string | null;
  firstName: string;
  lastName?: string | null;
  displayName?: string | null;
};

export type CredentialRow = {
  displayName: string;
  telegramUsername: string;
  username: string;
  password: string;
};

function passwordFromCsprng() {
  return generateReadablePassword(randomBytes(16));
}

function configuredAdminSet(): Set<string> {
  const raw = process.env.ADMIN_USERNAMES ?? "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().replace(/^@/, "").toLowerCase())
      .filter(Boolean),
  );
}

export async function importParticipants(
  rows: IncomingParticipant[],
  actorId?: string | null,
  source: "TELEGRAM" | "CSV" | "MANUAL" = "CSV",
  notes?: string,
) {
  const adminHandles = configuredAdminSet();
  const existing = await prisma.user.findMany({
    select: { username: true, telegramUserId: true },
  });
  const taken = new Set(existing.map((u) => u.username));

  // Deduplicate incoming rows by telegramUserId within the same batch
  const seenTgInBatch = new Set<string>();
  const dedupedRows: IncomingParticipant[] = [];
  let duplicateInBatch = 0;

  for (const row of rows) {
    const tgId = row.telegramUserId?.trim() || null;
    if (tgId) {
      if (seenTgInBatch.has(tgId)) {
        duplicateInBatch += 1;
        continue;
      }
      seenTgInBatch.add(tgId);
    }
    dedupedRows.push(row);
  }

  let created = 0;
  let updated = 0;
  let skipped = duplicateInBatch;
  const credentials: CredentialRow[] = [];

  for (const row of dedupedRows) {
    const firstName = row.firstName.trim();
    if (!firstName) {
      skipped += 1;
      continue;
    }
    const lastName = row.lastName?.trim() || null;
    const displayName = (row.displayName ?? `${firstName}${lastName ? ` ${lastName}` : ""}`).trim();
    const telegramUserId = row.telegramUserId?.trim() || null;
    const telegramUsername = row.telegramUsername?.replace(/^@/, "").trim() || null;

    if (telegramUserId) {
      const found = await prisma.user.findUnique({ where: { telegramUserId } });
      if (found) {
        // Idempotent update: NEVER overwrite passwordHash, mustChangePassword, role, orders, or budget!
        await prisma.user.update({
          where: { id: found.id },
          data: {
            firstName,
            lastName,
            telegramUsername,
          },
        });
        updated += 1;
        continue;
      }
    }

    const preferred = preferTelegramUsername(telegramUsername) ?? slugifyName(firstName, lastName);
    const username = uniqueUsername(preferred, taken);
    taken.add(username);
    const isAdminHandle =
      adminHandles.has(username.toLowerCase()) ||
      (telegramUsername ? adminHandles.has(telegramUsername.toLowerCase()) : false);
    const password = passwordFromCsprng();
    const passwordHash = await hashPassword(password);
    await prisma.user.create({
      data: {
        telegramUserId,
        telegramUsername,
        firstName,
        lastName,
        displayName,
        username,
        passwordHash,
        mustChangePassword: true,
        role: isAdminHandle ? "ADMIN" : "PARTICIPANT",
        participation: { create: {} },
      },
    });
    created += 1;
    credentials.push({
      displayName,
      telegramUsername: telegramUsername ? `@${telegramUsername}` : "",
      username,
      password,
    });
  }

  await prisma.importJob.create({
    data: {
      source,
      actorId: actorId ?? null,
      totalSeen: rows.length,
      createdCount: created,
      updatedCount: updated,
      skippedCount: skipped,
      notes: notes ?? null,
    },
  });

  return { created, updated, skipped, credentials };
}

export async function writeCredentialExport(credentials: CredentialRow[]) {
  if (credentials.length === 0) return null;
  const dir = path.resolve(
    /* turbopackIgnore: true */ process.cwd(),
    process.env.CREDENTIAL_EXPORT_DIR ?? "./private/credentials",
  );
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(/* turbopackIgnore: true */ dir, `wss-dinner-credentials-${stamp}.csv`);
  const header = "display_name,telegram_username,website_username,temporary_password";
  const body = credentials
    .map((row) =>
      [row.displayName, row.telegramUsername, row.username, row.password]
        .map((cell) => `"${cell.replaceAll('"', '""')}"`)
        .join(","),
    )
    .join("\n");
  await writeFile(file, `\uFEFF${header}\n${body}\n`, { mode: 0o600 });
  return file;
}

export function parseParticipantCsv(text: string): IncomingParticipant[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length === 0) return [];
  const header = splitCsv(lines[0]!).map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iFirst = idx(["first_name", "firstname", "نام", "name"]);
  const iLast = idx(["last_name", "lastname", "نام خانوادگی", "family"]);
  const iDisplay = idx(["display_name", "display", "نام نمایشی"]);
  const iTelegramId = idx(["telegram_user_id", "telegram_id", "tg_id"]);
  const iUsername = idx(["telegram_username", "username", "یوزرنیم"]);
  const rows: IncomingParticipant[] = [];
  for (const line of lines.slice(1)) {
    const cols = splitCsv(line);
    const firstName = (iFirst >= 0 ? cols[iFirst] : cols[0])?.trim() || "";
    rows.push({
      firstName,
      lastName: iLast >= 0 ? cols[iLast]?.trim() || null : null,
      displayName: iDisplay >= 0 ? cols[iDisplay]?.trim() || null : null,
      telegramUserId: iTelegramId >= 0 ? cols[iTelegramId]?.trim() || null : null,
      telegramUsername: iUsername >= 0 ? cols[iUsername]?.trim() || null : null,
    });
  }
  return rows;
}

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
