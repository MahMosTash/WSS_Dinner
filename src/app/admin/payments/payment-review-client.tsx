"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolvePostDeadlineAction, reviewPaymentAction } from "@/app/actions/admin";

export function PaymentReviewControls({
  paymentId,
  declaredAmount,
}: {
  paymentId: string;
  declaredAmount: number;
}) {
  const [approveState, approveAction, approvePending] = useActionState(reviewPaymentAction, null);
  const [rejectState, rejectAction, rejectPending] = useActionState(reviewPaymentAction, null);
  const [verified, setVerified] = useState(String(declaredAmount));
  const [reason, setReason] = useState("");
  const [showReject, setShowReject] = useState(false);

  return (
    <div className="space-y-3 pt-3 border-t border-border">
      <form action={approveAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="paymentId" value={paymentId} />
        <input type="hidden" name="decision" value="approve" />
        <div className="flex-1 min-w-[160px]">
          <label htmlFor={`ver-${paymentId}`} className="block text-xs font-medium text-muted mb-1">
            مبلغ تأییدشده واقعی (تومان)
          </label>
          <input
            id={`ver-${paymentId}`}
            name="verifiedAmount"
            type="text"
            dir="ltr"
            inputMode="numeric"
            required
            value={verified}
            onChange={(e) => setVerified(e.target.value)}
            className="field-input text-left tabular-nums text-sm"
          />
        </div>
        <button type="submit" disabled={approvePending} className="btn-primary btn-sm">
          {approvePending ? "در حال ثبت..." : "تأیید پرداخت"}
        </button>
        <button
          type="button"
          onClick={() => setShowReject((v) => !v)}
          className="btn-danger btn-sm"
        >
          رد رسید
        </button>
      </form>
      {approveState && "error" in approveState && (
        <p role="alert" className="text-xs text-danger">
          {approveState.error}
        </p>
      )}

      {showReject && (
        <form action={rejectAction} className="rounded-[6px] border border-danger-border bg-danger-soft p-3 space-y-2">
          <input type="hidden" name="paymentId" value={paymentId} />
          <input type="hidden" name="decision" value="reject" />
          <label htmlFor={`rej-${paymentId}`} className="block text-xs font-medium text-danger">
            دلیل رد رسید (برای شرکت‌کننده نمایش داده می‌شود)
          </label>
          <input
            id={`rej-${paymentId}`}
            name="reason"
            type="text"
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثلاً شماره پیگیری ناخوانا است یا واریز در حساب یافت نشد"
            className="field-input text-sm"
          />
          {rejectState && "error" in rejectState && (
            <p role="alert" className="text-xs text-danger">
              {rejectState.error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button type="submit" disabled={rejectPending} className="btn-danger btn-sm font-semibold">
              {rejectPending ? "در حال ثبت..." : "ثبت رد رسید"}
            </button>
            <button type="button" onClick={() => setShowReject(false)} className="btn-secondary btn-sm">
              انصراف
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function PostDeadlineResolveControls({
  paymentId,
  canFinalize,
}: {
  paymentId: string;
  canFinalize: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function resolve(finalize: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await resolvePostDeadlineAction(paymentId, finalize);
      if ("error" in res) setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 rounded-[6px] border border-warning-border bg-warning-soft p-3 space-y-2 text-xs">
      <p className="font-semibold text-warning">
        این رسید پیش از مهلت ارسال و پس از پایان مهلت تأیید شده است. وضعیت نهایی سفارش را مشخص کنید:
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !canFinalize}
          onClick={() => resolve(true)}
          className="btn-primary btn-sm"
        >
          تأیید و نهایی‌کردن سفارش
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => resolve(false)}
          className="btn-secondary btn-sm"
        >
          بستن هشدار (بدون نهایی‌کردن)
        </button>
      </div>
      {error && <p className="text-danger">{error}</p>}
    </div>
  );
}
