"use client";

import { useActionState } from "react";
import { setupAdminAction } from "@/app/actions/auth";

export function SetupForm() {
  const [state, action, pending] = useActionState(setupAdminAction, null);

  return (
    <form action={action} className="space-y-4" aria-labelledby="setup-heading">
      <div>
        <label htmlFor="setupSecret" className="block text-sm font-medium text-ink mb-1.5">
          کلید راه‌اندازی (SETUP_SECRET)
        </label>
        <input
          id="setupSecret"
          name="setupSecret"
          type="password"
          dir="ltr"
          required
          className="field-input text-left font-mono text-sm"
        />
        <p className="mt-1 text-xs text-faint">مقدار تنظیم‌شده در متغیر محیطی سرور</p>
      </div>

      <div>
        <label htmlFor="displayName" className="block text-sm font-medium text-ink mb-1.5">
          نام نمایشی مدیر
        </label>
        <input
          id="displayName"
          name="displayName"
          type="text"
          required
          className="field-input"
          placeholder="مثلاً سارا محمدی"
        />
      </div>

      <div>
        <label htmlFor="username" className="block text-sm font-medium text-ink mb-1.5">
          نام کاربری مدیر
        </label>
        <input
          id="username"
          name="username"
          type="text"
          dir="ltr"
          autoCapitalize="none"
          required
          className="field-input text-left"
          placeholder="مثلاً organizer"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-ink mb-1.5">
          رمز عبور (حداقل ۱۲ کاراکتر)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          minLength={12}
          autoComplete="new-password"
          required
          className="field-input text-left"
        />
      </div>

      <div>
        <label htmlFor="confirm" className="block text-sm font-medium text-ink mb-1.5">
          تکرار رمز عبور
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          dir="ltr"
          minLength={12}
          autoComplete="new-password"
          required
          className="field-input text-left"
        />
      </div>

      {state?.error && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "در حال ساخت حساب..." : "ایجاد حساب مدیر و ورود"}
      </button>
    </form>
  );
}
