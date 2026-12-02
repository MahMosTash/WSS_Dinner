import { Suspense } from "react";
import Link from "next/link";
import { CreditCard, ExternalLink, UtensilsCrossed } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import {
  EmptyState,
  LedgerRow,
  OrderStatusLabel,
  PageSkeleton,
  ToneNotice,
} from "@/components/ui";
import { myOrder } from "@/server/services/orders";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { isFinanciallyEligible } from "@/lib/domain/finance";
import { faNum, formatJalaliShort, toman } from "@/lib/format";
import { FinalizeOrderButton, OrderItemStepper } from "./order-actions";

const PAY_STATUS = {
  PENDING: { label: "در انتظار بررسی", cls: "text-warning" },
  APPROVED: { label: "تأییدشده", cls: "text-success" },
  REJECTED: { label: "ردشده", cls: "text-danger" },
} as const;

async function OrderContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const [data, settings] = await Promise.all([myOrder(user), getSettings()]);
        const { bundle, kind, groupId, groupName, ownerId } = data;
        const { money, status, counts, hasUnavailableItems } = bundle;
        const now = new Date();
        const canEdit = participantMutationsAllowed({
          now,
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });

        const isOwner = kind === "INDIVIDUAL" || ownerId === user.id || user.role === "ADMIN";
        const hasItems = bundle.order.items.some((i) => i.quantity > 0);
        const attending = bundle.members.some((m) => m.attendance === "ATTENDING");
        const eligible = isFinanciallyEligible(money, hasItems) && attending && !hasUnavailableItems;

        let finalizeDisabledReason: string | null = null;
        if (!canEdit) finalizeDisabledReason = "مهلت ثبت سفارش گذشته یا سفارش بسته است.";
        else if (!isOwner) finalizeDisabledReason = "فقط مالک گروه می‌تواند سفارش مشترک را نهایی کند.";
        else if (!attending) finalizeDisabledReason = "حضور حداقل یک عضو باید تأیید شده باشد.";
        else if (!hasItems) finalizeDisabledReason = "ابتدا حداقل یک غذا از منو انتخاب کنید.";
        else if (hasUnavailableItems)
          finalizeDisabledReason = "موارد ناموجود را از سفارش حذف کنید تا امکان نهایی‌شدن فعال شود.";
        else if (money.outstandingPayment > 0)
          finalizeDisabledReason = `برای نهایی‌کردن، ابتدا مانده ${toman(money.outstandingPayment)} باید پرداخت و تأیید شود.`;

        const recordedRefunds = bundle.order.refunds.filter((r) => r.kind === "RECORDED");

        return (
          <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">
                  {kind === "GROUP" ? `سفارش مشترک گروه «${groupName}»` : "سفارش فردی شما"}
                </h1>
                <p className="mt-1 text-xs text-muted tabular-nums">
                  {faNum(counts.originalParticipants)} عضو اصلی · {faNum(counts.plusOnes)} همراه · جمعاً{" "}
                  {faNum(counts.totalAttendees)} نفر
                </p>
              </div>
              <OrderStatusLabel status={status} />
            </header>

            {status === "FINALIZED" && (
              <ToneNotice tone="success" title="سفارش نهایی شده است">
                در تاریخ {formatJalaliShort(bundle.order.finalizedAt)}
                {bundle.order.finalizedBy ? ` توسط ${bundle.order.finalizedBy.displayName}` : ""} نهایی شد.
                {canEdit && " در صورت تغییر هر قلم، سفارش دوباره باز می‌شود و باید مجدداً نهایی کنید."}
              </ToneNotice>
            )}

            {hasUnavailableItems && (
              <ToneNotice tone="danger" title="وجود غذای ناموجود در سفارش">
                برخی اقلام این سفارش دیگر در منو موجود نیستند. لطفاً قبل از نهایی‌کردن آن‌ها را حذف یا جایگزین کنید.
              </ToneNotice>
            )}

            {money.refundObligation > 0 && (
              <ToneNotice tone="info" title="اضافه‌پرداخت ثبت‌شده">
                مبلغ {toman(money.refundObligation)} بیشتر از نیاز فعلی سفارش پرداخت و تأیید شده است. این مبلغ به عنوان تعهد بازپرداخت ثبت شده و توسط برگزارکننده تسویه می‌شود.
              </ToneNotice>
            )}

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Items & Payment history */}
              <div className="lg:col-span-7 space-y-6">
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink-deep">اقلام سفارش</h2>
                    {canEdit && (
                      <Link
                        href="/menu"
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                      >
                        <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>افزودن از منو</span>
                      </Link>
                    )}
                  </div>

                  {!hasItems ? (
                    <EmptyState
                      title="هنوز غذایی انتخاب نشده"
                      description="برای شروع، از منوی رستوران غذاهای مورد نظرتان را به سفارش اضافه کنید."
                      action={
                        canEdit ? (
                          <Link href="/menu" className="btn-primary">
                            مشاهده منو
                          </Link>
                        ) : undefined
                      }
                    />
                  ) : (
                    <div className="surface divide-y divide-border">
                      {bundle.order.items.map((item) => {
                        const unavailable = !item.menuItem.available || Boolean(item.menuItem.archivedAt);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 px-4 py-3.5"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink-deep">
                                {item.nameSnapshot}
                                {unavailable && (
                                  <span className="mr-2 text-xs font-medium text-danger">ناموجود</span>
                                )}
                              </p>
                              <p className="text-xs text-muted tabular-nums mt-0.5">
                                {toman(item.unitPriceToman)} × {faNum(item.quantity)} ={" "}
                                <span className="font-semibold text-ink">
                                  {toman(item.unitPriceToman * item.quantity)}
                                </span>
                              </p>
                              {kind === "GROUP" && item.addedBy && (
                                <p className="text-[11px] text-faint mt-0.5">
                                  ثبت‌شده توسط {item.addedBy.displayName}
                                </p>
                              )}
                            </div>

                            <OrderItemStepper
                              menuItemId={item.menuItemId}
                              nameFa={item.nameSnapshot}
                              quantity={item.quantity}
                              version={bundle.order.version}
                              canEdit={canEdit}
                              unavailable={unavailable}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Payment history */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink-deep">تاریخچه پرداخت‌های اضافه</h2>
                    {canEdit && money.outstandingPayment > 0 && (
                      <Link
                        href="/order/pay"
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ثبت رسید جدید</span>
                      </Link>
                    )}
                  </div>

                  {bundle.order.payments.length === 0 ? (
                    <p className="surface px-4 py-5 text-xs text-muted">
                      هنوز رسید پرداختی برای این سفارش ثبت نشده است.
                    </p>
                  ) : (
                    <div className="surface divide-y divide-border">
                      {bundle.order.payments.map((p) => {
                        const st = PAY_STATUS[p.status];
                        return (
                          <div key={p.id} className="px-4 py-3.5 space-y-1.5 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-ink-deep tabular-nums">
                                مبلغ اعلامی: {toman(p.declaredAmount)}
                                {p.status === "APPROVED" && p.verifiedAmount != null && (
                                  <span className="mr-2 text-xs font-medium text-success">
                                    (تأییدشده: {toman(p.verifiedAmount)})
                                  </span>
                                )}
                              </span>
                              <span className={`text-xs font-semibold ${st.cls}`}>{st.label}</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                              <span>
                                ارسال‌کننده: {p.submitter.displayName} · {formatJalaliShort(p.createdAt)}
                              </span>
                              <a
                                href={`/api/receipts/${p.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-brand hover:underline"
                              >
                                <span>مشاهده رسید</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </div>
                            {p.status === "REJECTED" && p.rejectionReason && (
                              <p className="rounded bg-danger-soft border border-danger-border px-2.5 py-1.5 text-xs text-danger">
                                دلیل رد: {p.rejectionReason}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {recordedRefunds.length > 0 && (
                  <section className="space-y-2">
                    <h2 className="text-sm font-semibold text-ink-deep">بازپرداخت‌های انجام‌شده</h2>
                    <div className="surface divide-y divide-border">
                      {recordedRefunds.map((r) => (
                        <div key={r.id} className="px-4 py-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-ink-deep tabular-nums">
                              {toman(r.amountToman)}
                            </p>
                            {r.note && <p className="text-muted mt-0.5">{r.note}</p>}
                          </div>
                          <span className="text-faint">{formatJalaliShort(r.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Financial summary & finalize box */}
              <div className="lg:col-span-5 space-y-4">
                <section className="surface p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-ink-deep">جمع‌بندی مالی</h2>
                  <dl>
                    <LedgerRow label="بودجه تخصیصی" value={toman(money.allocatedBudget)} />
                    <LedgerRow label="جمع اقلام" value={toman(money.orderSubtotal)} />
                    <LedgerRow label="مالیات بر ارزش افزوده (۱۰٪)" value={toman(money.orderTax)} />
                    <LedgerRow
                      label="جمع نهایی فاکتور"
                      value={toman(money.orderTotal)}
                      emphasis="strong"
                    />
                    <LedgerRow label="مبلغ اضافه مورد نیاز" value={toman(money.additionalRequired)} />
                    <LedgerRow
                      label="پرداخت تأییدشده خالص"
                      value={toman(money.approvedCredit)}
                      emphasis={money.approvedCredit > 0 ? "success" : "normal"}
                    />
                    {money.outstandingPayment > 0 ? (
                      <LedgerRow
                        label="مانده قابل پرداخت"
                        value={toman(money.outstandingPayment)}
                        emphasis="accent"
                      />
                    ) : (
                      <LedgerRow
                        label="مانده بودجه"
                        value={toman(money.remainingBudget)}
                        emphasis="strong"
                      />
                    )}
                    {money.refundObligation > 0 && (
                      <LedgerRow
                        label="تعهد بازپرداخت"
                        value={toman(money.refundObligation)}
                      />
                    )}
                  </dl>

                  {canEdit && money.outstandingPayment > 0 && (
                    <Link href="/order/pay" className="btn-primary w-full">
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      <span>پرداخت {toman(money.outstandingPayment)} و ثبت رسید</span>
                    </Link>
                  )}

                  {status !== "FINALIZED" && (
                    <FinalizeOrderButton
                      version={bundle.order.version}
                      disabled={!canEdit || !isOwner || !eligible}
                      disabledReason={finalizeDisabledReason}
                    />
                  )}
                </section>

                {kind === "GROUP" && groupId && (
                  <Link href={`/groups/${groupId}`} className="btn-secondary w-full">
                    مدیریت اعضای گروه «{groupName}»
                  </Link>
                )}
              </div>
            </div>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function OrderPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OrderContent />
    </Suspense>
  );
}
