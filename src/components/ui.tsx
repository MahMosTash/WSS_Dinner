import type { ReactNode } from "react";
import type { DerivedOrderStatus } from "@/lib/domain/order-status";
import { ORDER_STATUS_LABEL } from "@/lib/domain/order-status";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] bg-brand text-xs font-bold tracking-tight text-white"
      >
        W
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-bold text-ink-deep">شام عوامل WSS</span>
          <span className="text-[11px] text-muted">دانشگاه صنعتی شریف</span>
        </span>
      )}
    </span>
  );
}

const STATUS_DOT: Record<DerivedOrderStatus, { dot: string; text: string }> = {
  NOT_STARTED: { dot: "bg-faint", text: "text-muted" },
  DRAFT: { dot: "bg-muted", text: "text-muted" },
  ADDITIONAL_PAYMENT_REQUIRED: { dot: "bg-accent", text: "text-accent" },
  PAYMENT_UNDER_REVIEW: { dot: "bg-warning", text: "text-warning" },
  PAYMENT_REJECTED: { dot: "bg-danger", text: "text-danger" },
  READY_TO_FINALIZE: { dot: "bg-brand", text: "text-brand" },
  FINALIZED: { dot: "bg-success", text: "text-success" },
};

export function OrderStatusLabel({ status }: { status: DerivedOrderStatus }) {
  const style = STATUS_DOT[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${style.text}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${style.dot}`} />
      {ORDER_STATUS_LABEL[status]}
    </span>
  );
}

export function ToneNotice({
  tone,
  title,
  children,
}: {
  tone: "info" | "warning" | "danger" | "success";
  title?: string;
  children: ReactNode;
}) {
  const styles = {
    info: "bg-brand-soft border-brand-border text-ink",
    warning: "bg-warning-soft border-warning-border text-warning",
    danger: "bg-danger-soft border-danger-border text-danger",
    success: "bg-success-soft border-success-border text-success",
  }[tone];

  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-[6px] border px-4 py-3 text-sm ${styles}`}>
      {title && <p className="font-semibold mb-0.5">{title}</p>}
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

export function LedgerRow({
  label,
  value,
  emphasis = "normal",
  hint,
  dir,
}: {
  label: string;
  value: string;
  emphasis?: "normal" | "strong" | "accent" | "success";
  hint?: string;
  dir?: "ltr" | "rtl";
}) {
  const valueClass = {
    normal: "text-ink font-medium",
    strong: "text-ink-deep font-bold text-base",
    accent: "text-accent font-bold text-base",
    success: "text-success font-semibold",
  }[emphasis];

  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 border-b border-border last:border-b-0">
      <div>
        <dt className="text-sm text-muted">{label}</dt>
        {hint && <p className="text-xs text-faint mt-0.5">{hint}</p>}
      </div>
      <dd dir={dir} className={`tabular-nums shrink-0 ${valueClass}`}>
        {value}
      </dd>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-5 animate-pulse" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="h-7 w-48 rounded bg-surface-subtle" />
      <div className="h-28 w-full rounded-[8px] bg-surface-subtle" />
      <div className="h-44 w-full rounded-[8px] bg-surface-subtle" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface px-6 py-10 text-center space-y-2">
      <p className="text-base font-semibold text-ink-deep">{title}</p>
      <p className="text-sm text-muted max-w-md mx-auto">{description}</p>
      {action && <div className="pt-3">{action}</div>}
    </div>
  );
}
