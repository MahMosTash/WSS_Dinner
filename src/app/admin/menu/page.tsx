import { Suspense } from "react";
import Link from "next/link";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton, ToneNotice } from "@/components/ui";
import { groupedMenu, listRestaurants } from "@/server/services/menu";
import { getSettings } from "@/server/gate";
import { faNum } from "@/lib/format";
import {
  AddCategoryForm,
  AddMenuItemForm,
  ArchiveCategoryButton,
  ImportMenuCsvForm,
  MenuItemInlineRow,
  NewRestaurantForm,
  RestaurantToolbar,
} from "./menu-admin-client";

async function AdminMenuContent({
  searchParams,
}: {
  searchParams: Promise<{ restaurant?: string }>;
}) {
  const sp = await searchParams;
  const restaurantParam = sp.restaurant;
  return (
    <AdminFrame>
      {async () => {
        const [restaurants, settings] = await Promise.all([listRestaurants(), getSettings()]);
        const activeId = restaurantParam ?? settings.restaurantId ?? restaurants[0]?.id ?? null;
        const current = restaurants.find((r) => r.id === activeId) ?? null;
        const categories = current ? await groupedMenu(current.id, false) : [];
        const hasMeykhosh = restaurants.some((r) => r.name.includes("میخوش"));

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">مدیریت رستوران و منو</h1>
                <p className="text-xs text-muted mt-0.5">
                  سیاست تغییر قیمت: قیمت سفارش‌های نهایی‌شده هرگز تغییر نمی‌کند؛ تنها سفارش‌های پیش‌نویس همراه با اعلان به اعضا به‌روز می‌شوند.
                </p>
              </div>
              <Link href="/menu" className="btn-secondary btn-sm">
                پیش‌نمایش منوی شرکت‌کنندگان
              </Link>
            </header>

            {/* Restaurant switcher & toolbar */}
            <section className="surface p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {restaurants.map((r) => (
                    <Link
                      key={r.id}
                      href={`/admin/menu?restaurant=${r.id}`}
                      className={`rounded-[6px] px-3 py-1.5 text-xs font-medium border ${
                        current?.id === r.id
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      {r.name}
                      {r.branch ? ` (${r.branch})` : ""} ({faNum(r._count.items)})
                      {settings.restaurantId === r.id ? " ★" : ""}
                    </Link>
                  ))}
                </div>
                <RestaurantToolbar
                  restaurantId={current?.id ?? null}
                  pricesVerified={current?.pricesVerified ?? false}
                  hasMeykhosh={hasMeykhosh}
                />
              </div>

              {current?.notes && (
                <ToneNotice tone={current.pricesVerified ? "success" : "warning"}>
                  {current.notes}
                  {current.source && (
                    <span className="block mt-1 text-[11px] font-mono" dir="ltr">
                      Source: {current.source}
                    </span>
                  )}
                </ToneNotice>
              )}

              <div className="pt-3 border-t border-border">
                <NewRestaurantForm />
              </div>
            </section>

            {current && (
              <>
                <section className="surface p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-ink-deep">افزودن دسته‌بندی و آیتم منو</h2>
                  <AddCategoryForm restaurantId={current.id} />
                  <div className="pt-3 border-t border-border">
                    <AddMenuItemForm
                      restaurantId={current.id}
                      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                    />
                  </div>
                </section>

                {/* Categories & items */}
                <div className="space-y-5">
                  {categories.map((cat) => (
                    <section key={cat.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-ink-deep">
                          {cat.name} ({faNum(cat.items.length)})
                        </h3>
                        <ArchiveCategoryButton categoryId={cat.id} />
                      </div>
                      <div className="surface overflow-x-auto">
                        <table className="w-full text-xs text-right border-collapse">
                          <thead>
                            <tr className="border-b border-border bg-surface-subtle text-muted">
                              <th className="px-3 py-2 font-semibold">نام و توضیحات</th>
                              <th className="px-3 py-2 font-semibold">قیمت</th>
                              <th className="px-3 py-2 font-semibold">موجودی</th>
                              <th className="px-3 py-2 font-semibold">انتشار</th>
                              <th className="px-3 py-2 font-semibold">عملیات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {cat.items.map((item) => (
                              <MenuItemInlineRow
                                key={item.id}
                                item={item}
                                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                              />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ))}
                </div>

                <section className="surface p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-ink-deep">ورود منو از فایل CSV</h2>
                  <ImportMenuCsvForm restaurantId={current.id} />
                </section>
              </>
            )}
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ restaurant?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminMenuContent searchParams={searchParams} />
    </Suspense>
  );
}
