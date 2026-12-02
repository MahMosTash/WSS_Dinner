import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AdminFrame } from "@/components/admin-frame";
import { EmptyState, OrderStatusLabel, PageSkeleton } from "@/components/ui";
import { listPaymentsForAdmin } from "@/server/services/payments";
import { formatJalaliShort, toman } from "@/lib/format";
import { PaymentReviewControls, PostDeadlineResolveControls } from "./payment-review-client";

const FILTERS = [
  { key: "PENDING", label: "در انتظار بررسی" },
  { key: "POST_DEADLINE", label: "تعیین‌تکلیف پس از مهلت" },
  { key: "APPROVED", label: "تأییدشده" },
  { key: "REJECTED", label: "ردشده" },
  { key: "ALL", label: "همه" },
] as const;

async function AdminPaymentsContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const statusParam = sp.status ?? "PENDING";
  return (
    <AdminFrame>
      {async () => {
        const filter =
          statusParam === "ALL"
            ? undefined
            : (["PENDING", "APPROVED", "REJECTED", "POST_DEADLINE"].includes(statusParam)
                ? (statusParam as "PENDING" | "APPROVED" | "REJECTED" | "POST_DEADLINE")
                : "PENDING");
        const activeKey = filter ?? "ALL";
        const items = await listPaymentsForAdmin(filter);

        return (
          <div className="space-y-5">
            <header className="pb-4 border-b border-border flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">بررسی رسیدهای پرداخت</h1>
                <p className="text-xs text-muted mt-0.5">
                  مبلغ واقعی واریزشده در حساب را بررسی و ثبت کنید. رسیدهای در انتظار هرگز به عنوان اعتبار تأییدشده حساب نمی‌شوند.
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {FILTERS.map((f) => (
                  <Link
                    key={f.key}
                    href={`/admin/payments?status=${f.key}`}
                    className={`rounded-[6px] px-3 py-1.5 text-xs font-medium border ${
                      activeKey === f.key
                        ? "border-brand bg-brand text-white"
                        : "border-border bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </Link>
                ))}
              </div>
            </header>

            {items.length === 0 ? (
              <EmptyState
                title="موردی در این صف وجود ندارد"
                description="در این وضعیت هیچ رسیدی برای بررسی یافت نشد."
              />
            ) : (
              <div className="space-y-4">
                {items.map(({ payment, bundle }) => {
                  const isPdf = payment.receiptMime === "application/pdf";
                  const orderLabel =
                    payment.order.group?.name ?? payment.order.user?.displayName ?? payment.orderId;
                  return (
                    <article key={payment.id} className="surface p-5 grid gap-5 lg:grid-cols-12">
                      {/* Receipt preview */}
                      <div className="lg:col-span-5 space-y-2">
                        <div className="rounded-[6px] border border-border bg-surface-subtle overflow-hidden">
                          {isPdf ? (
                            <div className="p-6 text-center space-y-2">
                              <p className="text-sm font-medium text-ink">فایل PDF رسید</p>
                              <p className="text-xs text-muted break-all">{payment.originalFilename}</p>
                              <a
                                href={`/api/receipts/${payment.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-secondary btn-sm"
                              >
                                باز کردن PDF
                              </a>
                            </div>
                          ) : (
                            <a
                              href={`/api/receipts/${payment.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`/api/receipts/${payment.id}`}
                                alt={`رسید پرداخت ${payment.submitter.displayName}`}
                                className="max-h-72 w-full object-contain bg-white"
                              />
                            </a>
                          )}
                        </div>
                        <a
                          href={`/api/receipts/${payment.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                        >
                          <span>باز کردن در تب جدید ({payment.originalFilename})</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>

                      {/* Context + decision */}
                      <div className="lg:col-span-7 flex flex-col justify-between space-y-3">
                        <div className="space-y-2.5 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-ink-deep">
                                {payment.submitter.displayName}{" "}
                                <span className="text-xs font-normal text-muted" dir="ltr">
                                  @{payment.submitter.username}
                                </span>
                              </p>
                              <p className="text-xs text-muted">
                                سفارش:{" "}
                                <Link
                                  href={`/admin/orders/${payment.orderId}`}
                                  className="text-brand font-medium hover:underline"
                                >
                                  {payment.order.group ? `گروه «${orderLabel}»` : `فردی — ${orderLabel}`}
                                </Link>{" "}
                                · ارسال: {formatJalaliShort(payment.createdAt)}
                              </p>
                            </div>
                            {bundle && <OrderStatusLabel status={bundle.status} />}
                          </div>

                          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-[6px] bg-surface-subtle p-3 text-xs tabular-nums">
                            <div>
                              <dt className="text-muted">مبلغ اعلامی</dt>
                              <dd className="font-bold text-ink-deep mt-0.5">{toman(payment.declaredAmount)}</dd>
                            </div>
                            <div>
                              <dt className="text-muted">مانده سفارش</dt>
                              <dd className="font-bold text-accent mt-0.5">
                                {bundle ? toman(bundle.money.outstandingPayment) : "—"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">تأییدشده قبلی</dt>
                              <dd className="font-semibold text-success mt-0.5">
                                {bundle ? toman(bundle.money.approvedCredit) : "—"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">جمع با مالیات / بودجه</dt>
                              <dd className="font-medium text-ink mt-0.5">
                                {bundle
                                  ? `${toman(bundle.money.orderTotal)} / ${toman(bundle.money.allocatedBudget)}`
                                  : "—"}
                              </dd>
                            </div>
                          </dl>

                          {payment.status === "APPROVED" && (
                            <p className="text-xs text-success">
                              تأییدشده به مبلغ <strong>{toman(payment.verifiedAmount ?? 0)}</strong> توسط{" "}
                              {payment.reviewer?.displayName ?? "—"} در {formatJalaliShort(payment.reviewedAt)}
                            </p>
                          )}
                          {payment.status === "REJECTED" && (
                            <p className="text-xs text-danger">
                              ردشده توسط {payment.reviewer?.displayName ?? "—"} در{" "}
                              {formatJalaliShort(payment.reviewedAt)} — دلیل: {payment.rejectionReason}
                            </p>
                          )}
                        </div>

                        {payment.status === "PENDING" && (
                          <PaymentReviewControls
                            paymentId={payment.id}
                            declaredAmount={payment.declaredAmount}
                          />
                        )}

                        {payment.postDeadlineFlag && !payment.postDeadlineResolvedAt && bundle && (
                          <PostDeadlineResolveControls
                            paymentId={payment.id}
                            canFinalize={
                              bundle.money.outstandingPayment === 0 &&
                              bundle.order.items.some((i) => i.quantity > 0) &&
                              !bundle.order.finalizedAt
                            }
                          />
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminPaymentsContent searchParams={searchParams} />
    </Suspense>
  );
}
