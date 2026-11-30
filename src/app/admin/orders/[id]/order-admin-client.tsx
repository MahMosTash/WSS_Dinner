"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  adminCorrectOrderItemAction,
  adminFinalizeOrderAction,
  recordRefundAction,
} from "@/app/actions/admin";

export function AdminFinalizeToggle({
  orderId,
  isFinalized,
  canFinalize,
}: {
  orderId: string;
  isFinalized: boolean;
  canFinalize: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={pending || (!isFinalized && !canFinalize)}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await adminFinalizeOrderAction(orderId, !isFinalized);
            if ("error" in res) setError(res.error);
            router.refresh();
          });
        }}
        className={isFinalized ? "btn-secondary btn-sm w-full" : "btn-primary btn-sm w-full"}
      >
        {pending
          ? "در حال اجرا..."
          : isFinalized
            ? "بازگشایی سفارش (لغو نهایی)"
            : "نهایی‌کردن دستی سفارش"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function AdminCorrectItemForm({
  orderId,
  menuItems,
}: {
  orderId: string;
  menuItems: { id: string; nameFa: string }[];
}) {
  const [state, action, pending] = useActionState(adminCorrectOrderItemAction, null);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid sm:grid-cols-3 gap-2">
        <div className="sm:col-span-2">
          <label htmlFor="corr-item" className="block text-xs text-muted mb-1">
            آیتم منو
          </label>
          <select id="corr-item" name="menuItemId" className="field-input text-sm">
            {menuItems.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nameFa}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="corr-qty" className="block text-xs text-muted mb-1">
            تعداد جدید (۰ = حذف)
          </label>
          <input
            id="corr-qty"
            name="quantity"
            type="number"
            min={0}
            max={99}
            defaultValue={1}
            className="field-input text-sm tabular-nums"
          />
        </div>
      </div>
      <div>
        <label htmlFor="corr-note" className="block text-xs text-muted mb-1">
          توضیح اصلاح (ثبت در گزارش وقایع)
        </label>
        <input
          id="corr-note"
          name="note"
          type="text"
          placeholder="مثلاً جایگزینی غذای ناموجود با هماهنگی گروه"
          className="field-input text-sm"
        />
      </div>
      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        {pending ? "در حال ثبت..." : "ثبت اصلاح سفارش"}
      </button>
    </form>
  );
}

export function AdminRecordRefundForm({
  orderId,
  suggestedAmount,
}: {
  orderId: string;
  suggestedAmount: number;
}) {
  const [state, action, pending] = useActionState(recordRefundAction, null);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid sm:grid-cols-2 gap-2">
        <div>
          <label htmlFor="ref-amount" className="block text-xs text-muted mb-1">
            مبلغ بازپرداخت واقعی (تومان)
          </label>
          <input
            id="ref-amount"
            name="amountToman"
            type="text"
            dir="ltr"
            inputMode="numeric"
            defaultValue={suggestedAmount > 0 ? String(suggestedAmount) : ""}
            required
            className="field-input text-left text-sm tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="ref-note" className="block text-xs text-muted mb-1">
            توضیح / شماره پیگیری
          </label>
          <input
            id="ref-note"
            name="note"
            type="text"
            placeholder="مثلاً واریز به کارت ..."
            className="field-input text-sm"
          />
        </div>
      </div>
      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        {pending ? "در حال ثبت..." : "ثبت بازپرداخت انجام‌شده"}
      </button>
    </form>
  );
}
