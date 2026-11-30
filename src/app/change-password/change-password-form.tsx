"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/auth";

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(changePasswordAction, null);

  return (
    <form action={action} className="space-y-4" aria-labelledby="cp-heading">
      <div>
        <label htmlFor="current" className="block text-sm font-medium text-ink mb-1.5">
          {forced ? "رمز عبور موقت فعلی" : "رمز عبور فعلی"}
        </label>
        <input
          id="current"
          name="current"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className="field-input text-left"
        />
      </div>

      <div>
        <label htmlFor="next" className="block text-sm font-medium text-ink mb-1.5">
          رمز عبور جدید (حداقل ۱۰ کاراکتر)
        </label>
        <input
          id="next"
          name="next"
          type="password"
          dir="ltr"
          minLength={10}
          autoComplete="new-password"
          required
          className="field-input text-left"
        />
      </div>

      <div>
        <label htmlFor="confirm" className="block text-sm font-medium text-ink mb-1.5">
          تکرار رمز عبور جدید
        </label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          dir="ltr"
          minLength={10}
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
        {pending ? "در حال ذخیره..." : "ثبت رمز جدید و ادامه"}
      </button>
    </form>
  );
}
