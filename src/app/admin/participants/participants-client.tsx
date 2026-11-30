"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createManualUserAction,
  importParticipantsCsvAction,
  resetUserPasswordAction,
  updateUserAdminAction,
} from "@/app/actions/admin";
import { CopyButton } from "@/components/copy-button";

export function ManualUserForm() {
  const [state, action, pending] = useActionState(createManualUserAction, null);

  return (
    <form action={action} className="space-y-3">
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div>
          <label htmlFor="m-first" className="block text-xs text-muted mb-1">
            نام *
          </label>
          <input id="m-first" name="firstName" type="text" required className="field-input text-sm" />
        </div>
        <div>
          <label htmlFor="m-last" className="block text-xs text-muted mb-1">
            نام خانوادگی
          </label>
          <input id="m-last" name="lastName" type="text" className="field-input text-sm" />
        </div>
        <div>
          <label htmlFor="m-user" className="block text-xs text-muted mb-1">
            نام کاربری (اختیاری)
          </label>
          <input id="m-user" name="username" type="text" dir="ltr" className="field-input text-left text-sm" />
        </div>
        <div>
          <label htmlFor="m-tg" className="block text-xs text-muted mb-1">
            تلگرام (اختیاری)
          </label>
          <input id="m-tg" name="telegramUsername" type="text" dir="ltr" className="field-input text-left text-sm" />
        </div>
        <div>
          <label htmlFor="m-bud" className="block text-xs text-muted mb-1">
            بودجه اختصاصی (تومان)
          </label>
          <input
            id="m-bud"
            name="assignedBudgetToman"
            type="text"
            dir="ltr"
            inputMode="numeric"
            placeholder="پیش‌فرض"
            className="field-input text-left text-sm tabular-nums"
          />
        </div>
      </div>

      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "created" in state && (
        <div className="rounded-[6px] border border-success-border bg-success-soft p-3 text-xs space-y-1.5">
          <p className="font-semibold text-success">حساب جدید برای {state.created.displayName} ایجاد شد (فقط همین یک بار نمایش داده می‌شود):</p>
          <div className="flex flex-wrap items-center gap-3 font-mono text-ink-deep" dir="ltr">
            <span>username: {state.created.username}</span>
            <span>password: {state.created.temporaryPassword}</span>
            <CopyButton
              value={`نام کاربری: ${state.created.username}\nرمز موقت: ${state.created.temporaryPassword}`}
              label="کپی اطلاعات ورود"
            />
          </div>
        </div>
      )}

      <button type="submit" disabled={pending} className="btn-primary btn-sm">
        {pending ? "در حال ایجاد..." : "ایجاد حساب دستی"}
      </button>
    </form>
  );
}

export function ImportCsvForm() {
  const [state, action, pending] = useActionState(importParticipantsCsvAction, null);

  return (
    <form action={action} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="csvFile" className="block text-xs text-muted mb-1">
            فایل CSV (ستون‌ها: first_name, last_name, telegram_user_id, telegram_username)
          </label>
          <input
            id="csvFile"
            name="csvFile"
            type="file"
            accept=".csv,text/csv"
            className="field-input text-xs"
          />
        </div>
        <div>
          <label htmlFor="csvText" className="block text-xs text-muted mb-1">
            یا چسباندن مستقیم متن CSV
          </label>
          <textarea
            id="csvText"
            name="csvText"
            rows={2}
            dir="ltr"
            placeholder="first_name,last_name,telegram_username"
            className="field-input text-left font-mono text-xs min-h-[44px]"
          />
        </div>
      </div>

      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "summary" in state && (
        <div className="rounded-[6px] border border-success-border bg-success-soft p-3 text-xs text-success space-y-1">
          <p className="font-semibold">
            ورود انجام شد: {state.summary.created} جدید · {state.summary.updated} به‌روزرسانی · {state.summary.skipped} ردشده
          </p>
          {state.summary.exportPath && (
            <p className="text-ink font-mono break-all" dir="ltr">
              Credentials CSV: {state.summary.exportPath}
            </p>
          )}
        </div>
      )}

      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        {pending ? "در حال ورود..." : "ورود فهرست از CSV"}
      </button>
    </form>
  );
}

export function ParticipantRowEditor({
  user,
}: {
  user: {
    id: string;
    displayName: string;
    assignedBudgetToman: number | null;
    accountStatus: "ACTIVE" | "DISABLED";
  };
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(updateUserAdminAction, null);
  const [resetPending, startReset] = useTransition();
  const [resetResult, setResetResult] = useState<{
    username: string;
    temporaryPassword: string;
  } | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-brand font-medium hover:underline">
        ویرایش
      </button>
    );
  }

  return (
    <div className="space-y-2.5 min-w-[240px] py-1">
      <form action={action} className="space-y-2">
        <input type="hidden" name="userId" value={user.id} />
        <input
          name="displayName"
          type="text"
          defaultValue={user.displayName}
          aria-label="نام نمایشی"
          className="field-input min-h-[34px] py-1 text-xs"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <input
            name="assignedBudgetToman"
            type="text"
            dir="ltr"
            inputMode="numeric"
            defaultValue={user.assignedBudgetToman != null ? String(user.assignedBudgetToman) : ""}
            placeholder="بودجه پیش‌فرض"
            aria-label="بودجه اختصاصی"
            className="field-input min-h-[34px] py-1 text-left text-xs tabular-nums"
          />
          <select
            name="accountStatus"
            defaultValue={user.accountStatus}
            aria-label="وضعیت حساب"
            className="field-input min-h-[34px] py-1 text-xs"
          >
            <option value="ACTIVE">فعال</option>
            <option value="DISABLED">غیرفعال</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="submit" disabled={pending} className="btn-primary btn-sm">
            ذخیره
          </button>
          <button
            type="button"
            disabled={resetPending}
            onClick={() => {
              setResetError(null);
              startReset(async () => {
                const res = await resetUserPasswordAction(user.id);
                if ("error" in res) setResetError(res.error);
                else setResetResult(res.reset);
                router.refresh();
              });
            }}
            className="btn-secondary btn-sm"
          >
            بازنشانی رمز
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-xs text-muted px-1">
            بستن
          </button>
        </div>
        {state && "error" in state && <p className="text-[11px] text-danger">{state.error}</p>}
        {state && "ok" in state && <p className="text-[11px] text-success">{state.message}</p>}
      </form>

      {resetError && <p className="text-[11px] text-danger">{resetError}</p>}
      {resetResult && (
        <div className="rounded border border-warning-border bg-warning-soft p-2 text-[11px] space-y-1">
          <p className="font-semibold text-warning">رمز موقت جدید:</p>
          <div className="flex items-center justify-between gap-2 font-mono text-ink-deep" dir="ltr">
            <span>{resetResult.temporaryPassword}</span>
            <CopyButton value={resetResult.temporaryPassword} label="کپی" />
          </div>
        </div>
      )}
    </div>
  );
}
