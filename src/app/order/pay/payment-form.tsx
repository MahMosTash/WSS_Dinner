"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";

export function PaymentUploadForm({
  suggestedAmount,
  disabled,
}: {
  suggestedAmount: number;
  disabled: boolean;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(suggestedAmount > 0 ? String(suggestedAmount) : "");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setError("لطفاً تصویر یا فایل PDF رسید پرداخت را انتخاب کنید.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("amount", amount);
      fd.set("receipt", file);
      const res = await fetch("/api/payments", { method: "POST", body: fd });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "خطا در ثبت رسید.");
        setSubmitting(false);
        return;
      }
      router.push("/order");
      router.refresh();
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" aria-labelledby="pay-form-heading">
      <div>
        <label htmlFor="amount" className="block text-sm font-medium text-ink mb-1.5">
          مبلغ واریزی (به تومان)
        </label>
        <input
          id="amount"
          name="amount"
          type="text"
          inputMode="numeric"
          dir="ltr"
          required
          disabled={disabled || submitting}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="field-input text-left tabular-nums"
          placeholder="مثلاً 350000"
        />
        <p className="mt-1 text-xs text-muted">
          در سفارش گروهی، هر عضو می‌تواند بخشی از مانده را به‌صورت جداگانه واریز و رسید ارسال کند.
        </p>
      </div>

      <div>
        <label htmlFor="receipt" className="block text-sm font-medium text-ink mb-1.5">
          تصویر یا PDF رسید واریز
        </label>
        <input
          id="receipt"
          name="receipt"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          required
          disabled={disabled || submitting}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="field-input file:ml-3 file:rounded file:border-0 file:bg-brand-soft file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-brand"
        />
        <p className="mt-1 text-xs text-faint">فرمت‌های مجاز: JPG، PNG، WEBP یا PDF — حداکثر ۸ مگابایت</p>
      </div>

      {error && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}

      <button type="submit" disabled={disabled || submitting} className="btn-primary w-full">
        <Upload className="h-4 w-4" aria-hidden="true" />
        <span>{submitting ? "در حال ارسال رسید..." : "ثبت رسید پرداخت"}</span>
      </button>
    </form>
  );
}
