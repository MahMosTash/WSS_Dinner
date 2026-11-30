"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { attendanceAction } from "@/app/actions/participant";
import type { Attendance } from "@prisma/client";

const ATTENDANCE_OPTIONS = [
  {
    value: "ATTENDING" as const,
    label: "شرکت می‌کنم",
    desc: "بودجه شخصی فعال می‌شود",
  },
  {
    value: "PENDING" as const,
    label: "هنوز نامشخص",
    desc: "بعداً تصمیم می‌گیرم",
  },
  {
    value: "NOT_ATTENDING" as const,
    label: "شرکت نمی‌کنم",
    desc: "بدون بودجه و سفارش",
  },
];

export function AttendanceForm({
  initialAttendance,
  initialPlusOne,
  disabled,
}: {
  initialAttendance: Attendance;
  initialPlusOne: boolean;
  disabled: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState({ attendance: initialAttendance, plusOne: initialPlusOne });
  const [attendance, setAttendance] = useState<Attendance>(initialAttendance);
  const [plusOne, setPlusOne] = useState(initialPlusOne);
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const effectivePlusOne = attendance === "ATTENDING" ? plusOne : false;
  const isDirty = attendance !== saved.attendance || effectivePlusOne !== saved.plusOne;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (disabled || pending) return;
    setFeedback(null);
    const nextAttendance = attendance;
    const nextPlusOne = effectivePlusOne;

    startTransition(async () => {
      const fd = new FormData();
      fd.set("attendance", nextAttendance);
      fd.set("plusOne", nextPlusOne ? "yes" : "no");
      const res = await attendanceAction(null, fd);
      if ("error" in res && res.error) {
        setFeedback({ tone: "err", text: res.error });
        return;
      }
      setSaved({ attendance: nextAttendance, plusOne: nextPlusOne });
      setFeedback({
        tone: "ok",
        text: "message" in res && res.message ? res.message : "وضعیت حضور ذخیره شد.",
      });
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" aria-labelledby="att-heading">
      <fieldset className="space-y-2.5" disabled={disabled || pending}>
        <legend className="text-sm font-medium text-ink">وضعیت حضور در شام</legend>
        <div className="grid sm:grid-cols-3 gap-2.5">
          {ATTENDANCE_OPTIONS.map((opt) => {
            const selected = attendance === opt.value;
            return (
              <label
                key={opt.value}
                className={`relative flex items-start gap-2.5 rounded-[6px] border px-3.5 py-3 cursor-pointer transition-colors ${
                  selected
                    ? "border-brand bg-brand-soft text-ink-deep"
                    : "border-border bg-surface text-muted hover:bg-surface-subtle hover:text-ink"
                } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
              >
                <input
                  type="radio"
                  name="attendance"
                  value={opt.value}
                  checked={selected}
                  onChange={() => {
                    setAttendance(opt.value);
                    if (opt.value !== "ATTENDING") setPlusOne(false);
                    setFeedback(null);
                  }}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    selected ? "border-brand bg-brand text-white" : "border-border-strong bg-surface"
                  }`}
                >
                  {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-deep">{opt.label}</span>
                  <span className="block text-[11px] text-muted mt-0.5">{opt.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {attendance === "ATTENDING" && (
        <fieldset className="space-y-2" disabled={disabled || pending}>
          <legend className="text-sm font-medium text-ink">مهمان همراه (پلاس‌وان)</legend>
          <p className="text-xs text-muted">
            مهمان همراه بودجه اضافه دریافت نمی‌کند و هزینه غذای او از بودجه شما یا گروه تأمین می‌شود.
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            {(
              [
                { value: false, label: "همراه ندارم" },
                { value: true, label: "یک مهمان همراه دارم" },
              ] as const
            ).map((opt) => {
              const selected = plusOne === opt.value;
              return (
                <label
                  key={String(opt.value)}
                  className={`flex items-center gap-2.5 rounded-[6px] border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                    selected
                      ? "border-brand bg-brand-soft font-semibold text-ink-deep"
                      : "border-border bg-surface text-muted hover:bg-surface-subtle hover:text-ink"
                  } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <input
                    type="radio"
                    name="plusOne"
                    value={opt.value ? "yes" : "no"}
                    checked={selected}
                    onChange={() => {
                      setPlusOne(opt.value);
                      setFeedback(null);
                    }}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? "border-brand bg-brand text-white"
                        : "border-border-strong bg-surface"
                    }`}
                  >
                    {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {feedback && (
        <p
          role={feedback.tone === "err" ? "alert" : "status"}
          className={`rounded-[6px] border px-3 py-2 text-xs ${
            feedback.tone === "err"
              ? "border-danger-border bg-danger-soft text-danger"
              : "border-success-border bg-success-soft text-success"
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={disabled || pending || !isDirty}
          className="btn-primary btn-sm"
        >
          {pending ? "در حال ذخیره..." : "ذخیره تغییرات حضور"}
        </button>
        {!isDirty && !pending && !disabled && (
          <span className="text-xs text-faint">وضعیت فعلی ذخیره شده است.</span>
        )}
      </div>
    </form>
  );
}
