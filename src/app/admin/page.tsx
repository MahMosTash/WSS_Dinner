import { Suspense } from "react";
import Link from "next/link";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton, ToneNotice } from "@/components/ui";
import { adminOverview } from "@/server/services/reports";
import { formatRemaining, remainingMs } from "@/lib/domain/deadline";
import { faNum, formatJalaliDateTime, toman } from "@/lib/format";

function MetricTile({
  label,
  value,
  href,
  tone = "normal",
}: {
  label: string;
  value: string;
  href: string;
  tone?: "normal" | "accent" | "success" | "warning";
}) {
  const valCls = {
    normal: "text-ink-deep",
    accent: "text-accent",
    success: "text-success",
    warning: "text-warning",
  }[tone];

  return (
    <Link
      href={href}
      className="block px-4 py-3.5 hover:bg-surface-subtle transition-colors"
    >
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-lg font-bold tabular-nums ${valCls}`}>{value}</p>
    </Link>
  );
}

async function AdminOverviewContent() {
  return (
    <AdminFrame>
      {async () => {
        const ov = await adminOverview();
        const now = new Date();

        return (
          <div className="space-y-6">
            <header className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-border">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">نمای کلی رویداد</h1>
                <p className="text-xs text-muted mt-0.5">
                  {ov.settings.title} ·{" "}
                  {ov.settings.orderingOpen ? "ثبت سفارش باز است" : "ثبت سفارش متوقف است"} ·{" "}
                  {formatRemaining(remainingMs(now, ov.settings.orderingDeadlineAt))}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {ov.settings.orderingDeadlineAt && (
                  <span className="text-muted">
                    مهلت: {formatJalaliDateTime(ov.settings.orderingDeadlineAt)}
                  </span>
                )}
                <Link href="/admin/settings" className="btn-secondary btn-sm">
                  تنظیمات رویداد
                </Link>
              </div>
            </header>

            {ov.missingConfig.length > 0 && (
              <ToneNotice tone="warning" title="تنظیمات ضروری رویداد کامل نیست">
                <p>
                  موارد زیر هنوز تنظیم نشده‌اند: <strong>{ov.missingConfig.join("، ")}</strong>.{" "}
                  <Link href="/admin/settings" className="underline font-semibold">
                    تکمیل در تنظیمات رویداد
                  </Link>
                </p>
              </ToneNotice>
            )}

            {ov.postDeadlinePending > 0 && (
              <ToneNotice tone="danger" title="پرداخت‌های تأییدشده پس از پایان مهلت">
                <p>
                  {faNum(ov.postDeadlinePending)} رسید که پیش از مهلت ارسال شده بودند پس از پایان مهلت تأیید شده‌اند و نیازمند بررسی دستی هستند.{" "}
                  <Link href="/admin/payments?status=POST_DEADLINE" className="underline font-semibold">
                    مشاهده و تعیین‌تکلیف
                  </Link>
                </p>
              </ToneNotice>
            )}

            {/* Participation */}
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                حضور و شرکت‌کنندگان
              </h2>
              <div className="surface grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-border">
                <MetricTile label="کل شرکت‌کنندگان" value={faNum(ov.totalParticipants)} href="/admin/participants" />
                <MetricTile label="حاضرین تأییدشده" value={faNum(ov.attending)} href="/admin/participants?att=ATTENDING" tone="success" />
                <MetricTile label="عدم حضور" value={faNum(ov.notAttending)} href="/admin/participants?att=NOT_ATTENDING" />
                <MetricTile label="نامشخص" value={faNum(ov.pendingAttendance)} href="/admin/participants?att=PENDING" tone="warning" />
                <MetricTile label="مهمان همراه" value={faNum(ov.plusOnes)} href="/admin/participants?att=ATTENDING" />
                <MetricTile label="کل نفرات شام" value={faNum(ov.totalExpected)} href="/admin/reports" />
              </div>
            </section>

            {/* Orders & Queue */}
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                سفارش‌ها و صف بررسی
              </h2>
              <div className="surface grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-border">
                <MetricTile label="گروه‌های فعال" value={faNum(ov.groups)} href="/admin/groups" />
                <MetricTile label="سفارش‌های فردی" value={faNum(ov.individualOrders)} href="/admin/orders" />
                <MetricTile label="سفارش‌های نهایی‌شده" value={faNum(ov.finalized)} href="/admin/orders?status=finalized" tone="success" />
                <MetricTile
                  label="سفارش‌های ناتمام"
                  value={faNum(ov.incomplete)}
                  href="/admin/orders?status=incomplete"
                  tone={ov.incomplete > 0 ? "warning" : "normal"}
                />
                <MetricTile
                  label="رسید در انتظار بررسی"
                  value={faNum(ov.paymentsPending)}
                  href="/admin/payments?status=PENDING"
                  tone={ov.paymentsPending > 0 ? "accent" : "normal"}
                />
              </div>
            </section>

            {/* Financial reconciliation */}
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
                تطبیق مالی (تومان)
              </h2>
              <div className="surface grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-border">
                <MetricTile label="کل بودجه تخصیصی" value={toman(ov.allocated)} href="/admin/reports" />
                <MetricTile label="ارزش کل سفارش‌ها (با ۱۰٪ مالیات)" value={toman(ov.orderValue)} href="/admin/orders" />
                <MetricTile label="پرداخت اضافه تأییدشده" value={toman(ov.approved)} href="/admin/payments?status=APPROVED" tone="success" />
                <MetricTile
                  label="مانده پرداخت‌نشده"
                  value={toman(ov.outstanding)}
                  href="/admin/orders?status=outstanding"
                  tone={ov.outstanding > 0 ? "accent" : "normal"}
                />
                <MetricTile
                  label="تعهد بازپرداخت"
                  value={toman(ov.refunds)}
                  href="/admin/orders?status=refund"
                  tone={ov.refunds > 0 ? "warning" : "normal"}
                />
              </div>
            </section>

            {/* Quick operational links */}
            <section className="grid gap-3 sm:grid-cols-3 text-sm">
              <Link href="/admin/payments?status=PENDING" className="surface p-4 hover:bg-surface-subtle transition-colors">
                <p className="font-semibold text-ink-deep">بررسی رسیدهای پرداخت</p>
                <p className="text-xs text-muted mt-0.5">تأیید مبلغ واقعی یا رد رسید با دلیل</p>
              </Link>
              <Link href="/admin/menu" className="surface p-4 hover:bg-surface-subtle transition-colors">
                <p className="font-semibold text-ink-deep">مدیریت رستوران و منو</p>
                <p className="text-xs text-muted mt-0.5">ویرایش قیمت، موجودی، انتشار یا ورود CSV</p>
              </Link>
              <Link href="/admin/reports" className="surface p-4 hover:bg-surface-subtle transition-colors">
                <p className="font-semibold text-ink-deep">خروجی اکسل و CSV</p>
                <p className="text-xs text-muted mt-0.5">سفارش تجمیعی رستوران، حضور و گزارش مالی</p>
              </Link>
            </section>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminOverviewContent />
    </Suspense>
  );
}
