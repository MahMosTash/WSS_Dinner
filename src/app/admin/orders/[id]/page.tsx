import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin-frame";
import { LedgerRow, OrderStatusLabel, PageSkeleton } from "@/components/ui";
import { loadOrderBundle } from "@/server/order-context";
import { prisma } from "@/lib/prisma";
import { faNum, formatJalaliShort, toman } from "@/lib/format";
import {
  AdminCorrectItemForm,
  AdminFinalizeToggle,
  AdminRecordRefundForm,
} from "./order-admin-client";

async function AdminOrderDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminFrame>
      {async () => {
        const [bundle, settings] = await Promise.all([
          loadOrderBundle(id),
          prisma.eventSettings.findUnique({ where: { id: "default" } }),
        ]);
        if (!bundle) notFound();

        const menuItems = settings?.restaurantId
          ? await prisma.menuItem.findMany({
              where: { restaurantId: settings.restaurantId, archivedAt: null },
              orderBy: { nameFa: "asc" },
              select: { id: true, nameFa: true },
            })
          : [];

        const title = bundle.order.group?.name ?? bundle.order.user?.displayName ?? bundle.order.id;

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link href="/admin/orders" className="text-xs text-muted hover:underline">
                  ← بازگشت به فهرست سفارش‌ها
                </Link>
                <h1 className="mt-1 text-xl font-bold text-ink-deep">
                  {bundle.order.group ? `سفارش گروه «${title}»` : `سفارش فردی — ${title}`}
                </h1>
                <p className="text-xs text-muted mt-0.5 tabular-nums">
                  {faNum(bundle.counts.originalParticipants)} عضو اصلی + {faNum(bundle.counts.plusOnes)} همراه ={" "}
                  {faNum(bundle.counts.totalAttendees)} نفر
                </p>
              </div>
              <OrderStatusLabel status={bundle.status} />
            </header>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-5">
                <section className="surface p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-ink-deep">اقلام سفارش</h2>
                  {bundle.order.items.length === 0 ? (
                    <p className="text-xs text-muted">هیچ غذایی ثبت نشده است.</p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {bundle.order.items.map((item) => (
                        <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium text-ink-deep">{item.nameSnapshot}</p>
                            <p className="text-xs text-muted tabular-nums">
                              {toman(item.unitPriceToman)} × {faNum(item.quantity)}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {toman(item.unitPriceToman * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {menuItems.length > 0 && (
                    <div className="pt-4 border-t border-border">
                      <p className="text-xs font-semibold text-ink mb-2">اصلاح دستی اقلام (با ثبت در وقایع)</p>
                      <AdminCorrectItemForm orderId={bundle.order.id} menuItems={menuItems} />
                    </div>
                  )}
                </section>

                <section className="surface p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-ink-deep">پرداخت‌ها و بازپرداخت‌ها</h2>
                  {bundle.order.payments.length === 0 ? (
                    <p className="text-xs text-muted">پرداختی ثبت نشده است.</p>
                  ) : (
                    <ul className="divide-y divide-border text-xs">
                      {bundle.order.payments.map((p) => (
                        <li key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-medium text-ink-deep">
                              {p.submitter.displayName} — اعلامی {toman(p.declaredAmount)}
                              {p.verifiedAmount != null ? ` (تأییدشده ${toman(p.verifiedAmount)})` : ""}
                            </p>
                            <p className="text-muted">
                              وضعیت: {p.status} · {formatJalaliShort(p.createdAt)}
                              {p.rejectionReason ? ` · دلیل رد: ${p.rejectionReason}` : ""}
                            </p>
                          </div>
                          <a
                            href={`/api/receipts/${p.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-brand underline shrink-0"
                          >
                            رسید
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="pt-3 border-t border-border">
                    <p className="text-xs font-semibold text-ink mb-2">ثبت بازپرداخت انجام‌شده به شرکت‌کننده</p>
                    <AdminRecordRefundForm
                      orderId={bundle.order.id}
                      suggestedAmount={bundle.refundObligation}
                    />
                  </div>
                </section>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <section className="surface p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-ink-deep">تراز مالی سفارش</h2>
                  <dl>
                    <LedgerRow label="بودجه تخصیصی" value={toman(bundle.money.allocatedBudget)} />
                    <LedgerRow label="جمع اقلام" value={toman(bundle.money.orderSubtotal)} />
                    <LedgerRow label="مالیات (۱۰٪)" value={toman(bundle.money.orderTax)} />
                    <LedgerRow
                      label="جمع نهایی سفارش"
                      value={toman(bundle.money.orderTotal)}
                      emphasis="strong"
                    />
                    <LedgerRow label="پرداخت تأییدشده خالص" value={toman(bundle.money.approvedCredit)} />
                    <LedgerRow
                      label="مانده پرداخت"
                      value={toman(bundle.money.outstandingPayment)}
                      emphasis={bundle.money.outstandingPayment > 0 ? "accent" : "normal"}
                    />
                    <LedgerRow label="تعهد بازپرداخت" value={toman(bundle.refundObligation)} />
                    <LedgerRow label="بازپرداخت ثبت‌شده" value={toman(bundle.recordedRefundTotal)} />
                  </dl>
                  <AdminFinalizeToggle
                    orderId={bundle.order.id}
                    isFinalized={Boolean(bundle.order.finalizedAt)}
                    canFinalize={
                      bundle.money.outstandingPayment === 0 &&
                      bundle.order.items.some((i) => i.quantity > 0)
                    }
                  />
                </section>

                <section className="surface p-5 space-y-2">
                  <h2 className="text-sm font-semibold text-ink-deep">اعضا</h2>
                  <ul className="divide-y divide-border text-xs">
                    {bundle.members.map((m) => (
                      <li key={m.userId} className="py-2 flex justify-between">
                        <span>
                          {m.displayName} ({m.attendance}
                          {m.plusOne ? " + همراه" : ""})
                        </span>
                        <span className="tabular-nums font-medium">{toman(m.budgetToman)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminOrderDetailContent params={params} />
    </Suspense>
  );
}
