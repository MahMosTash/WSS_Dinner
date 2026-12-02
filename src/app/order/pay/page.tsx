import { Suspense } from "react";
import Link from "next/link";
import { ParticipantFrame } from "@/components/participant-frame";
import { LedgerRow, PageSkeleton, ToneNotice } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";
import { myOrder } from "@/server/services/orders";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { formatCardNumber, toman } from "@/lib/format";
import { PaymentUploadForm } from "./payment-form";

async function PayContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const [data, settings] = await Promise.all([myOrder(user), getSettings()]);
        const { bundle } = data;
        const { money } = bundle;
        const canEdit = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });
        const hasBankInfo = Boolean(settings.bankCardNumber || settings.bankSheba);

        return (
          <div className="mx-auto max-w-xl space-y-6">
            <header className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h1 id="pay-form-heading" className="text-xl font-bold text-ink-deep">
                  پرداخت مبلغ اضافه
                </h1>
                <p className="text-xs text-muted mt-0.5">
                  واریز کارت‌به‌کارت و بارگذاری رسید جهت بررسی برگزارکننده
                </p>
              </div>
              <Link href="/order" className="text-xs font-medium text-brand hover:underline">
                بازگشت به سفارش
              </Link>
            </header>

            <section className="surface p-5">
              <dl>
                <LedgerRow label="بودجه تخصیصی" value={toman(money.allocatedBudget)} />
                <LedgerRow label="جمع اقلام" value={toman(money.orderSubtotal)} />
                <LedgerRow label="مالیات (۱۰٪)" value={toman(money.orderTax)} />
                <LedgerRow
                  label="جمع نهایی سفارش"
                  value={toman(money.orderTotal)}
                  emphasis="strong"
                />
                <LedgerRow label="پرداخت تأییدشده قبلی" value={toman(money.approvedCredit)} />
                <LedgerRow
                  label="مانده قابل پرداخت"
                  value={toman(money.outstandingPayment)}
                  emphasis={money.outstandingPayment > 0 ? "accent" : "success"}
                />
              </dl>
            </section>

            {/* Bank details */}
            <section className="surface p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink-deep">اطلاعات حساب برای واریز</h2>
              {!hasBankInfo ? (
                <ToneNotice tone="warning" title="اطلاعات کارت بانکی هنوز ثبت نشده">
                  برگزارکننده هنوز شماره کارت یا شبا را در تنظیمات رویداد وارد نکرده است.
                </ToneNotice>
              ) : (
                <div className="space-y-3 text-sm">
                  {settings.bankCardNumber && (
                    <div className="flex items-center justify-between gap-2 rounded-[6px] bg-surface-subtle px-3.5 py-2.5">
                      <div>
                        <span className="block text-xs text-muted">شماره کارت</span>
                        <span dir="ltr" className="font-mono text-base font-bold text-ink-deep">
                          {formatCardNumber(settings.bankCardNumber)}
                        </span>
                      </div>
                      <CopyButton value={settings.bankCardNumber.replace(/\D/g, "")} label="کپی کارت" />
                    </div>
                  )}
                  {settings.bankSheba && (
                    <div className="flex items-center justify-between gap-2 rounded-[6px] bg-surface-subtle px-3.5 py-2.5">
                      <div className="min-w-0">
                        <span className="block text-xs text-muted">شماره شبا</span>
                        <span dir="ltr" className="font-mono text-xs font-semibold text-ink-deep break-all">
                          {settings.bankSheba}
                        </span>
                      </div>
                      <CopyButton value={settings.bankSheba} label="کپی شبا" />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
                    {settings.bankAccountHolder && (
                      <span>
                        به نام: <strong className="text-ink">{settings.bankAccountHolder}</strong>
                      </span>
                    )}
                    {settings.bankName && (
                      <span>
                        بانک: <strong className="text-ink">{settings.bankName}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </section>

            {money.outstandingPayment <= 0 ? (
              <ToneNotice tone="success" title="مانده پرداختی ندارید">
                سفارش شما در حال حاضر تحت پوشش بودجه یا پرداخت‌های تأییدشده است.{" "}
                <Link href="/order" className="underline font-semibold">
                  رفتن به سفارش
                </Link>
              </ToneNotice>
            ) : !canEdit ? (
              <ToneNotice tone="warning" title="ارسال رسید بسته است">
                مهلت ثبت سفارش به پایان رسیده یا سفارش موقتاً متوقف است.
              </ToneNotice>
            ) : (
              <div className="surface p-5">
                <PaymentUploadForm
                  suggestedAmount={money.outstandingPayment}
                  disabled={!canEdit || !hasBankInfo}
                />
              </div>
            )}
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function PayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayContent />
    </Suspense>
  );
}
