"use client";

import { useActionState, useState } from "react";
import { onboardingAction } from "@/app/actions/participant";
import { toman } from "@/lib/format";
import type { Attendance } from "@prisma/client";

export function OnboardingForm({
  defaultAttendance,
  defaultPlusOne,
  budgetToman,
  canEdit,
}: {
  defaultAttendance: Attendance;
  defaultPlusOne: boolean;
  budgetToman: number | null;
  canEdit: boolean;
}) {
  const [attendance, setAttendance] = useState<Attendance>(defaultAttendance);
  const [plusOne, setPlusOne] = useState(defaultPlusOne);
  const [path, setPath] = useState<"solo" | "create" | "join" | "later">("solo");
  const [state, action, pending] = useActionState(onboardingAction, null);

  return (
    <form action={action} className="space-y-6" aria-labelledby="onboard-heading">
      <fieldset className="space-y-2.5" disabled={!canEdit}>
        <legend className="text-sm font-semibold text-ink-deep">
          ۱. در شام عوامل WSS شرکت می‌کنید؟
        </legend>
        <div className="grid gap-2">
          {(
            [
              { value: "ATTENDING", label: "بله، می‌آیم", desc: "بودجه شخصی برای شما لحاظ می‌شود." },
              { value: "PENDING", label: "هنوز مطمئن نیستم", desc: "تا قبل از مهلت می‌توانید تصمیم بگیرید." },
              { value: "NOT_ATTENDING", label: "نه، نمی‌توانم بیایم", desc: "بودجه به فرد یا گروه دیگری منتقل نمی‌شود." },
            ] as const
          ).map((opt) => (
            <label
              key={opt.value}
              className={`flex items-start gap-3 rounded-[6px] border px-3.5 py-3 cursor-pointer transition-colors ${
                attendance === opt.value
                  ? "border-brand bg-brand-soft"
                  : "border-border bg-surface hover:bg-surface-subtle"
              }`}
            >
              <input
                type="radio"
                name="attendance"
                value={opt.value}
                checked={attendance === opt.value}
                onChange={() => {
                  setAttendance(opt.value);
                  if (opt.value !== "ATTENDING") setPlusOne(false);
                }}
                className="mt-1 accent-brand"
              />
              <span>
                <span className="block text-sm font-medium text-ink-deep">{opt.label}</span>
                <span className="block text-xs text-muted mt-0.5">{opt.desc}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {attendance === "ATTENDING" && (
        <>
          <fieldset className="space-y-2.5" disabled={!canEdit}>
            <legend className="text-sm font-semibold text-ink-deep">
              ۲. همراه (پلاس‌وان) با خودتان می‌آورید؟
            </legend>
            <p className="text-xs text-muted">
              آوردن مهمان همراه بودجه شما را افزایش نمی‌دهد
              {budgetToman != null ? ` (بودجه شما ${toman(budgetToman)} است)` : ""}؛ هزینه غذای همراه از بودجه مشترک یا پرداخت اضافه محاسبه می‌شود.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex items-center gap-2.5 rounded-[6px] border px-3.5 py-3 cursor-pointer ${
                  !plusOne ? "border-brand bg-brand-soft" : "border-border bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="plusOne"
                  value="no"
                  checked={!plusOne}
                  onChange={() => setPlusOne(false)}
                  className="accent-brand"
                />
                <span className="text-sm font-medium">خیر، تنها می‌آیم</span>
              </label>
              <label
                className={`flex items-center gap-2.5 rounded-[6px] border px-3.5 py-3 cursor-pointer ${
                  plusOne ? "border-brand bg-brand-soft" : "border-border bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="plusOne"
                  value="yes"
                  checked={plusOne}
                  onChange={() => setPlusOne(true)}
                  className="accent-brand"
                />
                <span className="text-sm font-medium">بله، یک همراه دارم</span>
              </label>
            </div>
          </fieldset>

          <fieldset className="space-y-2.5" disabled={!canEdit}>
            <legend className="text-sm font-semibold text-ink-deep">
              ۳. می‌خواهید چطور غذا سفارش بدهید؟
            </legend>
            <div className="grid gap-2">
              {(
                [
                  { value: "solo", label: "سفارش فردی", desc: "مستقیم به منو بروید و غذای خودتان را انتخاب کنید." },
                  { value: "create", label: "ساخت گروه جدید", desc: "با دوستانتان گروه بسازید و بودجه‌ها را تجمیع کنید." },
                  { value: "join", label: "عضویت در گروه دوستان", desc: "دعوت‌نامه‌ها یا گروه‌های عمومی را ببینید." },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-3 rounded-[6px] border px-3.5 py-3 cursor-pointer ${
                    path === opt.value
                      ? "border-brand bg-brand-soft"
                      : "border-border bg-surface hover:bg-surface-subtle"
                  }`}
                >
                  <input
                    type="radio"
                    name="path"
                    value={opt.value}
                    checked={path === opt.value}
                    onChange={() => setPath(opt.value)}
                    className="mt-1 accent-brand"
                  />
                  <span>
                    <span className="block text-sm font-medium text-ink-deep">{opt.label}</span>
                    <span className="block text-xs text-muted mt-0.5">{opt.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {attendance !== "ATTENDING" && <input type="hidden" name="path" value="later" />}
      {attendance !== "ATTENDING" && <input type="hidden" name="plusOne" value="no" />}

      {state?.error && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending || !canEdit} className="btn-primary w-full">
        {pending ? "در حال ثبت..." : "ذخیره و ادامه"}
      </button>
    </form>
  );
}
