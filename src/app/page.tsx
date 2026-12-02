import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Clock, MapPin, Users } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { LedgerRow, OrderStatusLabel, PageSkeleton, ToneNotice } from "@/components/ui";
import { dashboardPayload } from "@/server/services/participation";
import { formatRemaining, isPastDeadline, participantMutationsAllowed, remainingMs } from "@/lib/domain/deadline";
import { faNum, formatJalaliDateTime, toman } from "@/lib/format";

const ATTENDANCE_LABEL = {
  ATTENDING: "حضور تأییدشده",
  NOT_ATTENDING: "عدم حضور",
  PENDING: "در انتظار تصمیم",
} as const;

async function DashboardContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const data = await dashboardPayload(user);
        const now = new Date();
        const { settings, restaurant, participation, current, invitations, order } = data;
        const { bundle } = order;
        const { money, status, counts } = bundle;
        const deadlinePassed = isPastDeadline(now, settings.orderingDeadlineAt);
        const canEdit = participantMutationsAllowed({
          now,
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });
        const isGroupOwner = current.kind === "INDIVIDUAL" || current.ownerId === user.id;
        const latestRejected = bundle.order.payments.find((p) => p.status === "REJECTED");

        // Determine single primary next action
        let nextTitle = "";
        let nextBody = "";
        let nextHref = "/menu";
        let nextCta = "مشاهده منو";

        if (!settings.orderingOpen && user.role !== "ADMIN") {
          nextTitle = "ثبت سفارش هنوز باز نشده است";
          nextBody = "برگزارکننده در حال آماده‌سازی تنظیمات و منوی شام است. به‌محض باز شدن سفارش می‌توانید انتخاب کنید.";
          nextHref = "/profile";
          nextCta = "مشاهده وضعیت حساب";
        } else if (deadlinePassed) {
          nextTitle = status === "FINALIZED" ? "سفارش شما ثبت نهایی شده است" : "مهلت ثبت و ویرایش تمام شده است";
          nextBody =
            status === "FINALIZED"
              ? "دیگر نیازی به اقدامی از طرف شما نیست. جزئیات سفارش و پرداخت‌ها همچنان قابل مشاهده است."
              : "امکان تغییر سفارش یا گروه بسته شده است. اگر رسیدی قبل از مهلت فرستاده‌اید، برگزارکننده بررسی خواهد کرد.";
          nextHref = "/order";
          nextCta = "مشاهده جزئیات سفارش";
        } else if (participation.attendance === "PENDING") {
          nextTitle = "وضعیت حضورتان را مشخص کنید";
          nextBody = "برای فعال شدن بودجه و انتخاب غذا، ابتدا در بخش پروفایل یا راهنما حضورتان را تأیید کنید.";
          nextHref = "/profile";
          nextCta = "تأیید حضور";
        } else if (participation.attendance === "NOT_ATTENDING") {
          nextTitle = "عدم حضور شما ثبت شده است";
          nextBody = "تا قبل از پایان مهلت اگر نظرتان عوض شد، می‌توانید از پروفایل وضعیت حضورتان را تغییر دهید.";
          nextHref = "/profile";
          nextCta = "تغییر وضعیت حضور";
        } else if (status === "NOT_STARTED") {
          nextTitle = "غذاهای شام را انتخاب کنید";
          nextBody =
            current.kind === "GROUP"
              ? `شما در گروه «${current.groupName}» با بودجه مشترک ${toman(money.allocatedBudget)} هستید.`
              : `بودجه فعلی شما ${toman(money.allocatedBudget)} است. می‌توانید فردی سفارش بدهید یا گروه بسازید.`;
          nextHref = "/menu";
          nextCta = "رفتن به منوی رستوران";
        } else if (status === "PAYMENT_REJECTED") {
          nextTitle = "رسید پرداخت رد شده است";
          nextBody = latestRejected?.rejectionReason
            ? `دلیل: ${latestRejected.rejectionReason} — مانده قابل پرداخت: ${toman(money.outstandingPayment)}`
            : `لطفاً رسید جایگزین برای مبلغ ${toman(money.outstandingPayment)} بارگذاری کنید.`;
          nextHref = "/order/pay";
          nextCta = "ارسال رسید جایگزین";
        } else if (status === "ADDITIONAL_PAYMENT_REQUIRED") {
          nextTitle = `نیاز به پرداخت ${toman(money.outstandingPayment)} اضافه`;
          nextBody = "جمع سفارش از بودجه تخصیصی بیشتر است. پس از کارت‌به‌کارت، رسید را بارگذاری کنید تا پس از تأیید بتوانید سفارش را نهایی کنید.";
          nextHref = "/order/pay";
          nextCta = "پرداخت و ارسال رسید";
        } else if (status === "PAYMENT_UNDER_REVIEW") {
          nextTitle = "رسید پرداخت در صف بررسی است";
          nextBody = "به‌محض تأیید رسید توسط برگزارکننده، اعلان دریافت می‌کنید و دکمه نهایی‌کردن سفارش فعال می‌شود.";
          nextHref = "/order";
          nextCta = "پیگیری وضعیت پرداخت";
        } else if (status === "READY_TO_FINALIZE") {
          nextTitle = isGroupOwner ? "سفارش آماده نهایی‌کردن است" : "سفارش در انتظار نهایی‌شدن توسط سرگروه";
          nextBody = isGroupOwner
            ? "همه شرایط مالی برقرار است. قبل از پایان مهلت، سفارش را مرور و نهایی کنید."
            : "بودجه و پرداخت‌ها کامل است. مالک گروه باید سفارش مشترک را نهایی کند.";
          nextHref = "/order";
          nextCta = isGroupOwner ? "مرور و نهایی‌کردن سفارش" : "مشاهده سفارش گروه";
        } else {
          nextTitle = "سفارش شما نهایی شده است";
          nextBody = "تا قبل از پایان مهلت همچنان می‌توانید اقلام سفارش را ببینید یا در صورت نیاز ویرایش کنید.";
          nextHref = "/order";
          nextCta = "مشاهده یا ویرایش سفارش";
        }

        return (
          <div className="space-y-6">
            {/* Header & event metadata */}
            <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-4 border-b border-border">
              <div>
                <p className="text-xs font-medium text-muted">خوش آمدید، {user.displayName}</p>
                <h1 className="mt-0.5 text-2xl font-bold text-ink-deep">{settings.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  {restaurant && <span>رستوران: {restaurant.name}{restaurant.branch ? ` (${restaurant.branch})` : ""}</span>}
                  {settings.eventAt && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatJalaliDateTime(settings.eventAt)}
                    </span>
                  )}
                  {settings.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {settings.location}
                    </span>
                  )}
                </div>
              </div>

              <div className="inline-flex items-center gap-2 rounded-[6px] border border-border bg-surface px-3 py-2 text-xs">
                <Clock className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-ink-deep tabular-nums">
                    {formatRemaining(remainingMs(now, settings.orderingDeadlineAt))}
                  </p>
                  {settings.orderingDeadlineAt && (
                    <p className="text-[11px] text-muted">
                      مهلت: {formatJalaliDateTime(settings.orderingDeadlineAt)}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {settings.announcement && (
              <ToneNotice tone="info" title="اطلاعیه برگزارکننده">
                <p className="whitespace-pre-line">{settings.announcement}</p>
              </ToneNotice>
            )}

            {invitations.length > 0 && (
              <ToneNotice tone="warning" title={`${faNum(invitations.length)} دعوت‌نامه گروه در انتظار پاسخ`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>شما به گروه دعوت شده‌اید. می‌توانید دعوت‌ها را بررسی و قبول یا رد کنید.</span>
                  <Link href="/groups" className="font-semibold underline underline-offset-2">
                    مشاهده دعوت‌نامه‌ها
                  </Link>
                </div>
              </ToneNotice>
            )}

            {/* Main 2-column grid on desktop */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Primary next step + status */}
              <div className="lg:col-span-7 space-y-5">
                <section className="surface p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted">گام بعدی شما</span>
                    <OrderStatusLabel status={status} />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-ink-deep">{nextTitle}</h2>
                    <p className="text-sm text-muted leading-relaxed">{nextBody}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <Link href={nextHref} className="btn-primary">
                      <span>{nextCta}</span>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {canEdit && participation.attendance === "ATTENDING" && current.kind === "INDIVIDUAL" && (
                      <Link href="/groups" className="btn-secondary">
                        <Users className="h-4 w-4 text-muted" aria-hidden="true" />
                        <span>تشکیل یا عضویت در گروه</span>
                      </Link>
                    )}
                  </div>
                </section>

                {/* Participation & group block */}
                <section className="surface p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-ink-deep">وضعیت حضور و گروه</h2>
                    <Link href="/profile" className="text-xs font-medium text-brand hover:underline">
                      ویرایش حضور
                    </Link>
                  </div>

                  <dl className="divide-y divide-border text-sm">
                    <div className="flex justify-between py-2.5">
                      <dt className="text-muted">وضعیت حضور شما</dt>
                      <dd className="font-medium text-ink-deep">{ATTENDANCE_LABEL[participation.attendance]}</dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-muted">مهمان همراه (پلاس‌وان)</dt>
                      <dd className="font-medium text-ink-deep">
                        {participation.plusOne ? "بله (۱ نفر همراه — بدون بودجه اضافه)" : "خیر"}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-muted">حالت سفارش</dt>
                      <dd className="font-medium text-ink-deep">
                        {current.kind === "GROUP" ? (
                          <Link href={`/groups/${current.groupId}`} className="text-brand hover:underline">
                            گروه «{current.groupName}»
                          </Link>
                        ) : (
                          "سفارش فردی"
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-muted">تعداد افراد این سفارش</dt>
                      <dd className="tabular-nums text-ink-deep">
                        {faNum(counts.originalParticipants)} عضو اصلی + {faNum(counts.plusOnes)} همراه ={" "}
                        <span className="font-semibold">{faNum(counts.totalAttendees)} نفر</span>
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>

              {/* Financial ledger */}
              <div className="lg:col-span-5 space-y-5">
                <section className="surface p-5">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-semibold text-ink-deep">خلاصه مالی</h2>
                    <span className="text-xs text-muted">
                      {current.kind === "GROUP" ? "بودجه تجمیعی گروه" : "بودجه فردی"}
                    </span>
                  </div>

                  <dl>
                    <LedgerRow
                      label="بودجه تخصیصی"
                      value={toman(money.allocatedBudget)}
                      hint={
                        counts.plusOnes > 0
                          ? "مهمانان همراه بودجه اضافه دریافت نمی‌کنند."
                          : undefined
                      }
                    />
                    <LedgerRow
                      label="جمع نهایی سفارش (با ۱۰٪ مالیات)"
                      value={toman(money.orderTotal)}
                      hint={
                        money.orderSubtotal > 0
                          ? `جمع اقلام ${toman(money.orderSubtotal)} + مالیات ${toman(money.orderTax)}`
                          : undefined
                      }
                    />
                    {money.approvedCredit > 0 && (
                      <LedgerRow
                        label="پرداخت اضافه تأییدشده"
                        value={toman(money.approvedCredit)}
                        emphasis="success"
                      />
                    )}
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
                        label="اضافه‌پرداخت (قابل بازپرداخت)"
                        value={toman(money.refundObligation)}
                        hint="توسط برگزارکننده تسویه می‌شود."
                      />
                    )}
                  </dl>

                  {bundle.pendingPayments > 0 && (
                    <p className="mt-3 rounded-[6px] bg-warning-soft border border-warning-border px-3 py-2 text-xs text-warning">
                      {faNum(bundle.pendingPayments)} رسید پرداخت در انتظار تأیید برگزارکننده است.
                    </p>
                  )}
                </section>

                {/* Quick links */}
                <section className="surface p-4 flex items-center justify-between text-sm">
                  <span className="text-muted">تعداد اقلام انتخاب‌شده</span>
                  <Link href="/order" className="font-semibold text-brand hover:underline tabular-nums">
                    {faNum(bundle.order.items.reduce((s, i) => s + i.quantity, 0))} قلم ← مشاهده سفارش
                  </Link>
                </section>
              </div>
            </div>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
