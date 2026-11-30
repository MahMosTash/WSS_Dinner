import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { Errors } from "@/lib/errors";

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function getReceiptRoot(): string {
  const configured = process.env.RECEIPT_DIR ?? "./private/receipts";
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

function resolveReceiptFile(relative: string): string {
  const root = getReceiptRoot();
  const safeName = path.basename(relative);
  if (safeName !== relative || !/^[a-f0-9]{32}\.(jpeg|png|webp|pdf)$/.test(safeName)) {
    throw Errors.forbidden();
  }
  const full = path.join(/* turbopackIgnore: true */ root, safeName);
  if (!full.startsWith(root + path.sep)) throw Errors.forbidden();
  return full;
}

function sniffMime(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString() === "RIFF" &&
    buf.subarray(8, 12).toString() === "WEBP"
  ) {
    return "image/webp";
  }
  if (buf.length >= 5 && buf.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

export async function storeReceipt(file: File) {
  if (file.size <= 0 || file.size > MAX_BYTES) {
    throw Errors.invalid("حجم فایل رسید باید کمتر از ۸ مگابایت باشد.");
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime || !ALLOWED.has(mime)) {
    throw Errors.invalid("فقط تصویر JPG، PNG، WEBP یا فایل PDF پذیرفته می‌شود.");
  }
  const root = getReceiptRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  const id = randomBytes(16).toString("hex");
  const ext = mime === "application/pdf" ? "pdf" : mime.split("/")[1]!;
  const relative = `${id}.${ext}`;
  const full = resolveReceiptFile(relative);
  await writeFile(full, buf, { mode: 0o600 });
  return {
    relative,
    mime,
    sha256: createHash("sha256").update(buf).digest("hex"),
    originalFilename: file.name.slice(0, 180),
  };
}

export async function readReceipt(relative: string) {
  const full = resolveReceiptFile(relative);
  return readFile(/* turbopackIgnore: true */ full);
}

export async function removeReceipt(relative: string) {
  try {
    const full = resolveReceiptFile(relative);
    await unlink(/* turbopackIgnore: true */ full).catch(() => {});
  } catch {
    // Ignore invalid path on cleanup
  }
}
