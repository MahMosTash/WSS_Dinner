import "dotenv/config";
import { readFile } from "node:fs/promises";
import {
  importParticipants,
  parseParticipantCsv,
  writeCredentialExport,
  type IncomingParticipant,
} from "../src/server/services/import";

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

async function main() {
  const args = process.argv.slice(2);
  let jsonPath: string | null = null;
  let csvPath: string | null = null;
  let source: "TELEGRAM" | "CSV" | "MANUAL" = "TELEGRAM";
  let notes: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--json" && args[i + 1]) jsonPath = args[++i]!;
    else if (a === "--csv" && args[i + 1]) {
      csvPath = args[++i]!;
      source = "CSV";
    } else if (a === "--source" && args[i + 1]) {
      source = args[++i] as "TELEGRAM" | "CSV" | "MANUAL";
    } else if (a === "--notes" && args[i + 1]) {
      notes = args[++i]!;
    }
  }

  let rows: IncomingParticipant[] = [];
  if (csvPath) {
    const text = await readFile(csvPath, "utf-8");
    rows = parseParticipantCsv(text);
  } else {
    const raw = jsonPath ? await readFile(jsonPath, "utf-8") : await readStdin();
    const parsed = JSON.parse(raw) as
      | IncomingParticipant[]
      | { group?: { title?: string; peerId?: string }; participants: IncomingParticipant[] };
    if (Array.isArray(parsed)) {
      rows = parsed;
    } else {
      rows = parsed.participants ?? [];
      if (!notes && parsed.group?.title) {
        notes = `Telegram group: ${parsed.group.title} (${parsed.group.peerId ?? ""})`;
      }
    }
  }

  const res = await importParticipants(rows, null, source, notes);
  const exportFile = await writeCredentialExport(res.credentials);

  // Never print credentials or passwords to stdout/stderr
  console.log(
    JSON.stringify(
      {
        source,
        totalSeen: rows.length,
        created: res.created,
        updated: res.updated,
        skipped: res.skipped,
        credentialExportFile: exportFile,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
