"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, Search } from "lucide-react";
import { quantityAction } from "@/app/actions/participant";
import { computeOrderTotalWithTax } from "@/lib/domain/finance";
import { faNum, toman } from "@/lib/format";

type MenuCategoryDTO = {
  id: string;
  name: string;
  items: {
    id: string;
    nameFa: string;
    nameEn: string | null;
    description: string | null;
    priceToman: number;
    available: boolean;
    imagePath: string | null;
  }[];
};

export function MenuBrowser({
  categories,
  initialQuantities,
  initialVersion,
  allocatedBudget,
  approvedCredit,
  canOrder,
  lockReason,
}: {
  categories: MenuCategoryDTO[];
  initialQuantities: Record<string, number>;
  initialVersion: number;
  allocatedBudget: number;
  approvedCredit: number;
  canOrder: boolean;
  lockReason: string | null;
}) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>(initialQuantities);
  const [version, setVersion] = useState(initialVersion);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const priceById = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of categories) {
      for (const item of c.items) map.set(item.id, item.priceToman);
    }
    return map;
  }, [categories]);

  const orderSubtotal = useMemo(() => {
    let sum = 0;
    for (const [id, qty] of Object.entries(quantities)) {
      sum += (priceById.get(id) ?? 0) * qty;
    }
    return sum;
  }, [quantities, priceById]);

  const { tax: orderTax, total: orderTotal } = useMemo(
    () => computeOrderTotalWithTax(orderSubtotal),
    [orderSubtotal],
  );

  const itemCount = useMemo(
    () => Object.values(quantities).reduce((s, q) => s + q, 0),
    [quantities],
  );

  const additionalRequired = Math.max(0, orderTotal - allocatedBudget);
  const outstanding = Math.max(0, additionalRequired - approvedCredit);
  const remaining = Math.max(0, allocatedBudget - orderTotal);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .filter((c) => activeCategory === "ALL" || c.id === activeCategory)
      .map((c) => ({
        ...c,
        items: c.items.filter((item) => {
          if (!q) return true;
          return (
            item.nameFa.toLowerCase().includes(q) ||
            (item.nameEn?.toLowerCase().includes(q) ?? false) ||
            (item.description?.toLowerCase().includes(q) ?? false)
          );
        }),
      }))
      .filter((c) => c.items.length > 0);
  }, [categories, activeCategory, query]);

  async function updateQty(menuItemId: string, nextQty: number) {
    if (!canOrder || busyId) return;
    const prevQty = quantities[menuItemId] ?? 0;
    setError(null);
    setBusyId(menuItemId);
    setQuantities((prev) => {
      const copy = { ...prev };
      if (nextQty <= 0) delete copy[menuItemId];
      else copy[menuItemId] = nextQty;
      return copy;
    });

    const res = await quantityAction(menuItemId, nextQty, version);
    setBusyId(null);
    if ("error" in res) {
      // Roll back optimistic state and prompt refresh if concurrent conflict
      setQuantities((prev) => {
        const copy = { ...prev };
        if (prevQty <= 0) delete copy[menuItemId];
        else copy[menuItemId] = prevQty;
        return copy;
      });
      setError(res.error);
      startTransition(() => router.refresh());
    } else {
      setVersion(res.version);
    }
  }

  return (
    <div className="space-y-5">
      {/* Live budget impact bar */}
      <div className="sticky top-14 z-20 -mx-4 px-4 py-3 bg-canvas/95 border-b border-border">
        <div className="surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm tabular-nums">
            <div>
              <span className="text-muted text-xs block">بودجه</span>
              <span className="font-semibold text-ink-deep">{toman(allocatedBudget)}</span>
            </div>
            <div>
              <span className="text-muted text-xs block">جمع نهایی (با ۱۰٪ مالیات)</span>
              <span className="font-semibold text-ink-deep">{toman(orderTotal)}</span>
              {orderTax > 0 && (
                <span className="block text-[11px] text-faint">
                  اقلام {toman(orderSubtotal)} + مالیات {toman(orderTax)}
                </span>
              )}
            </div>
            {outstanding > 0 ? (
              <div>
                <span className="text-accent text-xs block">پرداخت اضافه</span>
                <span className="font-bold text-accent">{toman(outstanding)}</span>
              </div>
            ) : (
              <div>
                <span className="text-success text-xs block">مانده بودجه</span>
                <span className="font-semibold text-success">{toman(remaining)}</span>
              </div>
            )}
          </div>

          <Link href="/order" className="btn-primary btn-sm">
            مشاهده سفارش ({faNum(itemCount)})
          </Link>
        </div>

        {error && (
          <div role="alert" className="mt-2 rounded-[6px] border border-danger-border bg-danger-soft px-3.5 py-2 text-xs text-danger flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="underline font-semibold shrink-0"
            >
              تازه‌سازی
            </button>
          </div>
        )}
      </div>

      {lockReason && (
        <div className="rounded-[6px] border border-warning-border bg-warning-soft px-4 py-3 text-sm text-warning">
          {lockReason}
        </div>
      )}

      {/* Search & categories */}
      <div className="space-y-3">
        <search>
          <label htmlFor="menu-search" className="sr-only">
            جست‌وجو در منو
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-faint"
              aria-hidden="true"
            />
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در نام غذا یا مواد اولیه..."
              className="field-input ps-10"
            />
          </div>
        </search>

        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="دسته‌بندی غذاها">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "ALL"}
            onClick={() => setActiveCategory("ALL")}
            className={`shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium border transition-colors ${
              activeCategory === "ALL"
                ? "border-brand bg-brand text-white"
                : "border-border bg-surface text-muted hover:text-ink"
            }`}
          >
            همه
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium border transition-colors ${
                activeCategory === cat.id
                  ? "border-brand bg-brand text-white"
                  : "border-border bg-surface text-muted hover:text-ink"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Items grouped by category */}
      {filteredCategories.length === 0 ? (
        <div className="surface p-8 text-center text-sm text-muted">
          موردی مطابق جست‌وجوی شما پیدا نشد.
        </div>
      ) : (
        <div className="space-y-7">
          {filteredCategories.map((cat) => (
            <section key={cat.id} aria-labelledby={`cat-${cat.id}`} className="space-y-2.5">
              <h2 id={`cat-${cat.id}`} className="text-base font-bold text-ink-deep">
                {cat.name}
              </h2>
              <div className="surface divide-y divide-border">
                {cat.items.map((item) => {
                  const qty = quantities[item.id] ?? 0;
                  const unavailable = !item.available;
                  const isBusy = busyId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-3 sm:gap-4 px-3.5 sm:px-4 py-3.5 ${
                        unavailable ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {item.imagePath && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={item.imagePath}
                            alt={item.nameFa}
                            width={96}
                            height={64}
                            loading="lazy"
                            decoding="async"
                            className="h-15 w-22 sm:h-16 sm:w-24 shrink-0 rounded-[6px] border border-border object-cover bg-surface-subtle"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <h3 className="text-sm font-semibold text-ink-deep">{item.nameFa}</h3>
                            {item.nameEn && (
                              <span className="text-xs text-faint" dir="ltr">
                                {item.nameEn}
                              </span>
                            )}
                            {unavailable && (
                              <span className="text-[11px] font-medium text-danger">ناموجود</span>
                            )}
                          </div>
                          {item.description && (
                            <p className="mt-0.5 text-xs text-muted leading-relaxed">
                              {item.description}
                            </p>
                          )}
                          <p className="mt-1.5 text-sm font-semibold text-ink tabular-nums">
                            {toman(item.priceToman)}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {qty === 0 ? (
                          <button
                            type="button"
                            disabled={!canOrder || unavailable || isBusy}
                            onClick={() => updateQty(item.id, 1)}
                            className="btn-secondary btn-sm min-w-[84px]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>افزودن</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1 rounded-[6px] border border-brand-border bg-brand-soft p-0.5">
                            <button
                              type="button"
                              aria-label={`افزایش تعداد ${item.nameFa}`}
                              disabled={!canOrder || unavailable || isBusy}
                              onClick={() => updateQty(item.id, qty + 1)}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-surface text-brand hover:bg-white disabled:opacity-40"
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <span className="min-w-[28px] text-center text-sm font-bold text-ink-deep tabular-nums">
                              {faNum(qty)}
                            </span>
                            <button
                              type="button"
                              aria-label={`کاهش تعداد ${item.nameFa}`}
                              disabled={!canOrder || isBusy}
                              onClick={() => updateQty(item.id, qty - 1)}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-surface text-ink hover:bg-white disabled:opacity-40"
                            >
                              <Minus className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
