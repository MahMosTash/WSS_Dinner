"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, Trash2 } from "lucide-react";
import { finalizeAction, quantityAction } from "@/app/actions/participant";
import { faNum } from "@/lib/format";

export function OrderItemStepper({
  menuItemId,
  nameFa,
  quantity,
  version,
  canEdit,
  unavailable,
}: {
  menuItemId: string;
  nameFa: string;
  quantity: number;
  version: number;
  canEdit: boolean;
  unavailable: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(next: number) {
    setError(null);
    startTransition(async () => {
      const res = await quantityAction(menuItemId, next, version);
      if ("error" in res) setError(res.error);
      router.refresh();
    });
  }

  if (!canEdit) {
    return <span className="text-sm font-medium tabular-nums">× {faNum(quantity)}</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          aria-label={`افزایش ${nameFa}`}
          disabled={pending || unavailable}
          onClick={() => change(quantity + 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-surface hover:bg-surface-subtle disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span className="min-w-[24px] text-center text-sm font-semibold tabular-nums">
          {faNum(quantity)}
        </span>
        <button
          type="button"
          aria-label={`کاهش ${nameFa}`}
          disabled={pending}
          onClick={() => change(quantity - 1)}
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-surface hover:bg-surface-subtle disabled:opacity-40"
        >
          {quantity === 1 ? (
            <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
          ) : (
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
      {error && <p className="text-[11px] text-danger">{error}</p>}
    </div>
  );
}

export function FinalizeOrderButton({
  version,
  disabled,
  disabledReason,
}: {
  version: number;
  disabled: boolean;
  disabledReason: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onFinalize() {
    setError(null);
    startTransition(async () => {
      const res = await finalizeAction(version);
      if ("error" in res) setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={onFinalize}
        className="btn-primary w-full"
      >
        {pending ? "در حال نهایی‌کردن..." : "نهایی‌کردن سفارش"}
      </button>
      {disabledReason && <p className="text-xs text-muted">{disabledReason}</p>}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
