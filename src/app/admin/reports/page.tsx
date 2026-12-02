import { Suspense } from "react";
import { Download } from "lucide-react";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton } from "@/components/ui";
import { buildRestaurantOrderTable } from "@/server/services/reports";
import { faNum, toman } from "@/lib/format";

const EXPORT_CARDS = [
  {
    kind: "restaurant",
    title: "سفارش تجمیعی رستوران (فقط سفارش‌های نهایی‌شده)",
    desc: "فهرست تجمیع‌شده هر غذا، دسته‌بندی، تعداد کل، قیمت واحد و مبلغ کل جهت ارسال به رستوران.",
  },
  {
    kind: "restaurant-incomplete",
    title: "سفارش تجمیعی پیش‌نویس / ناتمام (جداگانه)",
    desc: "اقلام انتخاب‌شده در سفارش‌هایی که هنوز نهایی نشده‌اند جهت پیگیری قبل از پایان مهلت.",
  },
  {
    kind: "orders",
    title: "گزارش جزئیات کامل سفارش‌ها",
    desc: "نام گروه یا فرد، اعضا، پلاس‌وان‌ها، اقلام، جمع سفارش، بودجه، پرداخت تأییدشده و مانده.",
  },
  {
    kind: "attendance",
    title: "فهرست حضور و مهمانان همراه",
    desc: "وضعیت حضور هر شرکت‌کننده، مهمان همراه، گروه و مجموع افراد مرتبط.",
  },
  {
    kind: "financial",
    title: "گزارش تطبیق مالی و بازپرداخت‌ها",
    desc: "بودجه تخصیصی، ارزش سفارش‌ها، پرداخت‌های تأییدشده/در انتظار/ردشده، تعهدات بازپرداخت و مبالغ مستردشده.",
  },
] as const;

async function AdminReportsContent() {
  return (
    <AdminFrame>
      {async () => {
        const finalizedTable = await buildRestaurantOrderTable("finalized");
        const totalQty = finalizedTable.rows.reduce((s, r) => s + Number(r[2] ?? 0), 0);

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border">
              <h1 className="text-xl font-bold text-ink-deep">گزارش‌ها و خروجی اکسل / CSV</h1>
              <p className="text-xs text-muted mt-0.5">
                فایل‌های خروجی با کدگذاری UTF-8 BOM (برای نمایش صحیح فارسی در Excel) و ایمن‌سازی در برابر تزریق فرمول تولید می‌شوند و هیچ رمز عبوری در آن‌ها قرار نمی‌گیرد.
              </p>
            </header>

            <section className="surface divide-y divide-border">
              {EXPORT_CARDS.map((card) => (
                <div
                  key={card.kind}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <h2 className="text-sm font-semibold text-ink-deep">{card.title}</h2>
                    <p className="text-xs text-muted mt-0.5">{card.desc}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/api/admin/export/${card.kind}?format=xlsx`}
                      className="btn-primary btn-sm"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Excel</span>
                    </a>
                    <a
                      href={`/api/admin/export/${card.kind}?format=csv`}
                      className="btn-secondary btn-sm"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>CSV</span>
                    </a>
                  </div>
                </div>
              ))}
            </section>

            {/* Live preview of finalized restaurant order */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink-deep">
                  پیش‌نمایش سفارش نهایی رستوران ({faNum(totalQty)} پرس · جمع نهایی{" "}
                  {toman(finalizedTable.grandTotal)})
                </h2>
              </div>
              {finalizedTable.rows.length === 0 ? (
                <p className="surface p-5 text-xs text-muted">
                  هنوز هیچ سفارش نهایی‌شده‌ای ثبت نشده است.
                </p>
              ) : (
                <div className="surface overflow-x-auto">
                  <table className="w-full text-xs text-right border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle text-muted">
                        {finalizedTable.headers.map((h) => (
                          <th key={h} className="px-3 py-2.5 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {finalizedTable.rows.map((r, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2.5 font-medium text-ink-deep">{r[0]}</td>
                          <td className="px-3 py-2.5 text-muted">{r[1]}</td>
                          <td className="px-3 py-2.5 font-semibold">{faNum(Number(r[2]))}</td>
                          <td className="px-3 py-2.5">{toman(Number(r[3]))}</td>
                          <td className="px-3 py-2.5 font-semibold">{toman(Number(r[4]))}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t-2 border-border bg-surface-subtle/60">
                      <tr>
                        <td colSpan={4} className="px-3 py-2 text-muted font-medium">
                          جمع اقلام
                        </td>
                        <td className="px-3 py-2 font-semibold">{toman(finalizedTable.subtotal)}</td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="px-3 py-2 text-muted font-medium">
                          مالیات بر ارزش افزوده (۱۰٪)
                        </td>
                        <td className="px-3 py-2 font-semibold">{toman(finalizedTable.tax)}</td>
                      </tr>
                      <tr className="border-t border-border">
                        <td colSpan={4} className="px-3 py-2.5 font-bold text-ink-deep">
                          جمع نهایی فاکتور
                        </td>
                        <td className="px-3 py-2.5 font-bold text-ink-deep">
                          {toman(finalizedTable.grandTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminReportsContent />
    </Suspense>
  );
}
