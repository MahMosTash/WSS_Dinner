const PERSIAN_DIGIT = /[۰-۹]/g;
const NON_USERNAME = /[^a-z0-9._-]/g;

const PERSIAN_TO_LATIN: Record<string, string> = {
  ا: "a",
  آ: "a",
  ب: "b",
  پ: "p",
  ت: "t",
  ث: "s",
  ج: "j",
  چ: "ch",
  ح: "h",
  خ: "kh",
  د: "d",
  ذ: "z",
  ر: "r",
  ز: "z",
  ژ: "zh",
  س: "s",
  ش: "sh",
  ص: "s",
  ض: "z",
  ط: "t",
  ظ: "z",
  ع: "a",
  غ: "gh",
  ف: "f",
  ق: "gh",
  ک: "k",
  گ: "g",
  ل: "l",
  م: "m",
  ن: "n",
  و: "v",
  ه: "h",
  ی: "y",
  ي: "y",
  ء: "",
  ئ: "y",
  ؤ: "v",
  أ: "a",
  إ: "e",
  ة: "h",
  "‌": "",
};

function toLatinDigits(value: string) {
  return value.replace(PERSIAN_DIGIT, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export function slugifyName(firstName: string, lastName?: string | null): string {
  const raw = `${firstName} ${lastName ?? ""}`.trim().toLowerCase();
  const transliterated = [...raw]
    .map((ch) => PERSIAN_TO_LATIN[ch] ?? ch)
    .join("");
  const ascii = toLatinDigits(transliterated)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, ".")
    .replace(NON_USERNAME, "")
    .replace(/\.+/g, ".")
    .replace(/^[._-]+|[._-]+$/g, "");
  return ascii.slice(0, 24) || "user";
}

export function preferTelegramUsername(telegramUsername?: string | null): string | null {
  if (!telegramUsername) return null;
  const cleaned = telegramUsername.replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{5,32}$/.test(cleaned)) return null;
  return cleaned;
}

export function uniqueUsername(
  base: string,
  taken: Set<string>,
  suffixFactory: (n: number) => string = (n) => String(n),
): string {
  const root = (base || "user").slice(0, 28);
  if (!taken.has(root)) return root;
  let n = 2;
  while (n < 10_000) {
    const candidate = `${root.slice(0, 28 - suffixFactory(n).length - 1)}_${suffixFactory(n)}`;
    if (!taken.has(candidate)) return candidate;
    n += 1;
  }
  throw new Error("Could not allocate a unique username");
}

export function generateReadablePassword(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  if (bytes.length < 12) throw new Error("Need at least 12 random bytes");
  let out = "";
  for (let i = 0; i < 12; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  const groups = out.match(/.{1,4}/g) ?? [out];
  return groups.join("-");
}
