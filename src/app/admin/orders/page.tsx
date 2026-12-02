import { Suspense } from "react";
import Link from "next/link";
import { AdminFrame } from "@/components/admin-frame";
import { EmptyState, OrderStatusLabel, PageSkeleton } from "@/components/ui";
import { allActiveOrderBundles } from "@/server/order-context";
import { faNum, formatJalaliShort, toman } from "@/lib/format";

const ORDER_FILTERS = [
  { key: "all", label: "همه" },
  { key: "finalized", label: "نهایی‌شده" },
  { key: "incomplete", label: "ناتمام" },
  { key: "outstanding", label: "دارای مانده پرداخت" },
  { key: "refund", label: "نیازمند بازپرداخت" },
] as const;

async function AdminOrdersContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status ?? "all";
  const q = sp.q ?? "";
  return (
    <AdminFrame>
      {async () => {
        const all = await allActiveOrderBundles();
        const query = q.trim().toLowerCase();

        const filtered = all.filter((b) => {
          if (status === "finalized" && b.status !== "FINALIZED") return false;
          if (status === "incomplete" && (b.status === "FINALIZED" || b.status === "NOT_STARTED"))
            return false;
          if (status === "outstanding" && b.money.outstandingPayment <= 0) return false;
          if (status === "refund" && b.refundObligation <= 0) return false;
          if (query) {
            const hay = [
              b.order.group?.name ?? "",
              b.order.user?.displayName ?? "",
              ...b.members.map((m) => `${m.displayName} ${m.username}`),
            ]
              .join(" ")
              .toLowerCase();
            if (!hay.includes(query)) return false;
          }
          return true;
        });

        return (
          <div className="space-y-5">
            <header className="pb-4 border-b border-border flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">مدیریت سفارش‌ها</h1>
                <p className="text-xs text-muted mt-0.5">
                  نمایش {faNum(filtered.length)} سفارش از {faNum(all.length)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <search>
                  <form method="GET" action="/admin/orders" className="flex items-center gap-1.5">
                    <input type="hidden" name="status" value={status} />
                    <label htmlFor="order-q" className="sr-only">
                      جست‌وجوی سفارش
                    </label>
                    <input
                      id="order-q"
                      name="q"
                      type="search"
                      defaultValue={q}
                      placeholder="جست‌وجوی نام یا گروه..."
                      className="field-input min-h-[36px] py-1 text-xs w-48"
                    />
                    <button type="submit" className="btn-secondary btn-sm">
                      جست‌وجو
                    </button>
                  </form>
                </search>
              </div>
            </header>

            <div className="flex flex-wrap gap-1">
              {ORDER_FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={`/admin/orders?status=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                  className={`rounded-[6px] px-3 py-1.5 text-xs font-medium border ${
                    status === f.key
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </Link>
              ))}
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="سفارشی یافت نشد"
                description="فیلتر یا عبارت جست‌وجو را تغییر دهید."
              />
            ) : (
              <div className="surface overflow-x-auto">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle text-muted">
                      <th className="px-3 py-2.5 font-semibold">گروه / فرد</th>
                      <th className="px-3 py-2.5 font-semibold">اعضا / همراه</th>
                      <th className="px-3 py-2.5 font-semibold">اقلام</th>
                      <th className="px-3 py-2.5 font-semibold">بودجه</th>
                      <th className="px-3 py-2.5 font-semibold">جمع نهایی (با مالیات)</th>
                      <th className="px-3 py-2.5 font-semibold">پرداخت تأییدشده</th>
                      <th className="px-3 py-2.5 font-semibold">مانده</th>
                      <th className="px-3 py-2.5 font-semibold">وضعیت</th>
                      <th className="px-3 py-2.5 font-semibold">آخرین تغییر</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border tabular-nums">
                    {filtered.map((b) => {
                      const title = b.order.group?.name ?? b.order.user?.displayName ?? "—";
                      const itemsText = b.order.items
                        .filter((i) => i.quantity > 0)
                        .map((i) => `${i.nameSnapshot}×${faNum(i.quantity)}`)
                        .join("، ");
                      return (
                        <tr key={b.order.id} className="hover:bg-surface-subtle/60">
                          <td className="px-3 py-3">
                            <Link
                              href={`/admin/orders/${b.order.id}`}
                              className="font-semibold text-brand hover:underline"
                            >
                              {title}
                            </Link>
                            <span className="block text-[11px] text-faint">
                              {b.order.group ? "گروهی" : "فردی"}
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {faNum(b.counts.originalParticipants)} + {faNum(b.counts.plusOnes)} ={" "}
                            <strong>{faNum(b.counts.totalAttendees)}</strong>
                          </td>
                          <td className="px-3 py-3 max-w-[220px] truncate text-muted" title={itemsText}>
                            {itemsText || "—"}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">{toman(b.money.allocatedBudget)}</td>
                          <td className="px-3 py-3 whitespace-nowrap font-medium">{toman(b.money.orderTotal)}</td>
                          <td className="px-3 py-3 whitespace-nowrap text-success">
                            {toman(b.money.approvedCredit)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {b.money.outstandingPayment > 0 ? (
                              <span className="font-semibold text-accent">
                                {toman(b.money.outstandingPayment)}
                              </span>
                            ) : b.refundObligation > 0 ? (
                              <span className="font-semibold text-warning">
                                بازپرداخت: {toman(b.refundObligation)}
                              </span>
                            ) : (
                              "۰"
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <OrderStatusLabel status={b.status} />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-faint">
                            {formatJalaliShort(b.order.updatedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminOrdersContent searchParams={searchParams} />
    </Suspense>
  );
}
