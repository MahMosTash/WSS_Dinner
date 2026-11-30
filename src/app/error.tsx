"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-canvas px-4">
      <div className="surface max-w-md w-full p-6 text-center space-y-3">
        <h1 className="text-lg font-bold text-ink-deep">خطایی در بارگذاری صفحه رخ داد</h1>
        <p className="text-sm text-muted">
          لطفاً دوباره تلاش کنید یا به صفحه اصلی برگردید.
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button type="button" onClick={reset} className="btn-primary btn-sm">
            تلاش مجدد
          </button>
          <Link href="/" className="btn-secondary btn-sm">
            صفحه اصلی
          </Link>
        </div>
      </div>
    </div>
  );
}
