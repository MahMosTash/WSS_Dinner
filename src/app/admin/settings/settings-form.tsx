"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSettingsAction } from "@/app/actions/admin";

export function EventSettingsForm({
  settings,
  restaurants,
  eventAtLocal,
  deadlineLocal,
}: {
  settings: {
    title: string;
    location: string | null;
    restaurantId: string | null;
    defaultBudgetToman: number | null;
    groupSizeLimit: number | null;
    bankCardNumber: string | null;
    bankSheba: string | null;
    bankAccountHolder: string | null;
    bankName: string | null;
    announcement: string | null;
    orderingOpen: boolean;
  };
  restaurants: { id: string; name: string; branch: string | null }[];
  eventAtLocal: string;
  deadlineLocal: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<{ ok: true; message: string } | { error: string } | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState(null);
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await saveSettingsAction(null, fd);
      setState(res);
      if ("ok" in res) router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="surface p-5 space-y-4">
        <h2 className="text-sm font-semibold text-ink-deep">مشخصات اصلی رویداد</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="title" className="block text-xs font-medium text-muted mb-1">
              عنوان رویداد
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              defaultValue={settings.title}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="location" className="block text-xs font-medium text-muted mb-1">
              مکان برگزاری شام
            </label>
            <input
              id="location"
              name="location"
              type="text"
              defaultValue={settings.location ?? ""}
              placeholder="مثلاً رستوران میخوش یا دانشگاه شریف"
              className="field-input"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="eventAt" className="block text-xs font-medium text-muted mb-1">
              زمان برگزاری شام (ساعت تهران)
            </label>
            <input
              id="eventAt"
              name="eventAt"
              type="datetime-local"
              dir="ltr"
              defaultValue={eventAtLocal}
              className="field-input text-left"
            />
          </div>
          <div>
            <label htmlFor="orderingDeadlineAt" className="block text-xs font-medium text-muted mb-1">
              مهلت نهایی ثبت و ویرایش سفارش (ساعت تهران)
            </label>
            <input
              id="orderingDeadlineAt"
              name="orderingDeadlineAt"
              type="datetime-local"
              dir="ltr"
              defaultValue={deadlineLocal}
              className="field-input text-left"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="restaurantId" className="block text-xs font-medium text-muted mb-1">
              رستوران فعال
            </label>
            <select
              id="restaurantId"
              name="restaurantId"
              defaultValue={settings.restaurantId ?? ""}
              className="field-input"
            >
              <option value="">انتخاب نشده</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.branch ? ` (${r.branch})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="defaultBudgetToman" className="block text-xs font-medium text-muted mb-1">
              بودجه پیش‌فرض هر نفر (تومان)
            </label>
            <input
              id="defaultBudgetToman"
              name="defaultBudgetToman"
              type="text"
              dir="ltr"
              inputMode="numeric"
              defaultValue={settings.defaultBudgetToman != null ? String(settings.defaultBudgetToman) : ""}
              placeholder="مثلاً 1000000"
              className="field-input text-left tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="groupSizeLimit" className="block text-xs font-medium text-muted mb-1">
              حداکثر اعضای گروه (خالی = نامحدود)
            </label>
            <input
              id="groupSizeLimit"
              name="groupSizeLimit"
              type="text"
              dir="ltr"
              inputMode="numeric"
              defaultValue={settings.groupSizeLimit != null ? String(settings.groupSizeLimit) : ""}
              placeholder="نامحدود"
              className="field-input text-left tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 pt-2 cursor-pointer">
          <input
            type="checkbox"
            name="orderingOpen"
            defaultChecked={settings.orderingOpen}
            className="h-4 w-4 accent-brand"
          />
          <span className="text-sm font-medium text-ink-deep">
            ثبت سفارش و تغییرات توسط شرکت‌کنندگان باز باشد
          </span>
        </label>
      </div>

      <div className="surface p-5 space-y-4">
        <h2 className="text-sm font-semibold text-ink-deep">اطلاعات بانکی برای پرداخت اضافه</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="bankCardNumber" className="block text-xs font-medium text-muted mb-1">
              شماره کارت ۱۶ رقمی
            </label>
            <input
              id="bankCardNumber"
              name="bankCardNumber"
              type="text"
              dir="ltr"
              defaultValue={settings.bankCardNumber ?? ""}
              placeholder="6037-9975-..."
              className="field-input text-left font-mono"
            />
          </div>
          <div>
            <label htmlFor="bankAccountHolder" className="block text-xs font-medium text-muted mb-1">
              نام صاحب حساب
            </label>
            <input
              id="bankAccountHolder"
              name="bankAccountHolder"
              type="text"
              defaultValue={settings.bankAccountHolder ?? ""}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="bankName" className="block text-xs font-medium text-muted mb-1">
              نام بانک
            </label>
            <input
              id="bankName"
              name="bankName"
              type="text"
              defaultValue={settings.bankName ?? ""}
              placeholder="مثلاً بانک سامان"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="bankSheba" className="block text-xs font-medium text-muted mb-1">
              شماره شبا (اختیاری)
            </label>
            <input
              id="bankSheba"
              name="bankSheba"
              type="text"
              dir="ltr"
              defaultValue={settings.bankSheba ?? ""}
              placeholder="IR..."
              className="field-input text-left font-mono text-sm"
            />
          </div>
        </div>
      </div>

      <div className="surface p-5 space-y-3">
        <label htmlFor="announcement" className="block text-sm font-semibold text-ink-deep">
          اطلاعیه عمومی در صفحه اصلی شرکت‌کنندگان (اختیاری)
        </label>
        <textarea
          id="announcement"
          name="announcement"
          rows={3}
          defaultValue={settings.announcement ?? ""}
          placeholder="یادآوری درباره زمان، مکان یا نکات سفارش..."
          className="field-input min-h-[88px]"
        />
      </div>

      {state && "error" in state && (
        <p role="alert" className="rounded-[6px] border border-danger-border bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state && "ok" in state && (
        <p role="status" className="rounded-[6px] border border-success-border bg-success-soft px-4 py-2.5 text-sm text-success">
          {state.message}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "در حال ذخیره..." : "ذخیره تنظیمات رویداد"}
      </button>
    </form>
  );
}
