"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="space-y-4" aria-labelledby="login-heading">
      {nextPath && <input type="hidden" name="next" value={nextPath} />}
      <div>
        <label htmlFor="username" className="block text-sm font-medium text-ink mb-1.5">
          نام کاربری
        </label>
        <input
          id="username"
          name="username"
          type="text"
          dir="ltr"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="field-input text-left"
          placeholder="مثلاً ali.rezayi"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-ink mb-1.5">
          رمز عبور
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className="field-input text-left"
        />
      </div>

      {state?.error && (
        <p
          role="alert"
          aria-live="polite"
          className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "در حال ورود..." : "ورود به سامانه"}
      </button>
    </form>
  );
}
