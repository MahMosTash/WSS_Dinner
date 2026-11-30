import * as jalaali from "jalaali-js";

const FA_NUM = new Intl.NumberFormat("fa-IR");

export function faNum(value: number): string {
  return FA_NUM.format(value);
}

export function toman(value: number): string {
  return `${FA_NUM.format(value)} تومان`;
}

export function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
}

export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

export function parseTomanInput(raw: string): number {
  const cleaned = toLatinDigits(raw).replace(/[,٬\s_]/g, "").trim();
  if (!/^\d+$/.test(cleaned)) return NaN;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) ? n : NaN;
}

export function toTehranParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export function formatJalaliDateTime(date: Date | null | undefined): string {
  if (!date) return "تعیین نشده";
  const p = toTehranParts(date);
  const j = jalaali.toJalaali(p.year, p.month, p.day);
  const hh = String(p.hour).padStart(2, "0");
  const mm = String(p.minute).padStart(2, "0");
  const monthName = JALALI_MONTHS[j.jm - 1] ?? String(j.jm);
  return toPersianDigits(`${j.jd} ${monthName} ${j.jy}، ساعت ${hh}:${mm}`);
}

export function formatJalaliShort(date: Date | null | undefined): string {
  if (!date) return "—";
  const p = toTehranParts(date);
  const j = jalaali.toJalaali(p.year, p.month, p.day);
  const hh = String(p.hour).padStart(2, "0");
  const mm = String(p.minute).padStart(2, "0");
  return toPersianDigits(`${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")} ${hh}:${mm}`);
}

/**
 * Formats a Date into YYYY-MM-DDTHH:mm in Asia/Tehran for <input type="datetime-local">.
 */
export function toTehranDateTimeLocal(date: Date | null | undefined): string {
  if (!date) return "";
  const p = toTehranParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/**
 * Parses a YYYY-MM-DDTHH:mm string as Asia/Tehran (+03:30) wall time.
 */
export function fromTehranDateTimeLocal(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) return null;
  const iso = trimmed.length === 16 ? `${trimmed}:00+03:30` : `${trimmed}+03:30`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatCardNumber(card: string | null | undefined): string {
  if (!card) return "—";
  const digits = toLatinDigits(card).replace(/\D/g, "");
  if (digits.length === 16) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8, 12)}-${digits.slice(12, 16)}`;
  }
  return card;
}

export function displayNameOf(user: { displayName: string; telegramUsername?: string | null }) {
  return user.telegramUsername ? `${user.displayName} (@${user.telegramUsername})` : user.displayName;
}
