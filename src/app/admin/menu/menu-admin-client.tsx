"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  archiveCategoryAction,
  archiveMenuItemAction,
  createRestaurantAction,
  importMenuCsvAction,
  publishRestaurantMenuAction,
  seedMeykhoshAction,
  toggleMenuItemAvailabilityAction,
  upsertCategoryAction,
  upsertMenuItemAction,
  verifyRestaurantPricesAction,
} from "@/app/actions/admin";

export function RestaurantToolbar({
  restaurantId,
  pricesVerified,
  hasMeykhosh,
}: {
  restaurantId: string | null;
  pricesVerified: boolean;
  hasMeykhosh: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!hasMeykhosh && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await seedMeykhoshAction();
              router.refresh();
            })
          }
          className="btn-secondary btn-sm"
        >
          بارگذاری پیش‌نویس منوی میخوش (دلینو)
        </button>
      )}
      {restaurantId && (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await verifyRestaurantPricesAction(restaurantId, !pricesVerified);
                router.refresh();
              })
            }
            className="btn-secondary btn-sm"
          >
            {pricesVerified ? "لغو برچسب تأیید قیمت" : "تأیید صحت قیمت‌ها"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await publishRestaurantMenuAction(restaurantId, true);
                router.refresh();
              })
            }
            className="btn-primary btn-sm"
          >
            انتشار همه آیتم‌ها
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await publishRestaurantMenuAction(restaurantId, false);
                router.refresh();
              })
            }
            className="btn-secondary btn-sm"
          >
            مخفی‌کردن همه (پیش‌نویس)
          </button>
        </>
      )}
    </div>
  );
}

export function NewRestaurantForm() {
  const [state, action, pending] = useActionState(createRestaurantAction, null);
  return (
    <form action={action} className="grid sm:grid-cols-4 gap-2 items-end">
      <div>
        <label htmlFor="r-name" className="block text-xs text-muted mb-1">
          نام رستوران جدید
        </label>
        <input id="r-name" name="name" type="text" required className="field-input text-xs" />
      </div>
      <div>
        <label htmlFor="r-branch" className="block text-xs text-muted mb-1">
          شعبه (اختیاری)
        </label>
        <input id="r-branch" name="branch" type="text" className="field-input text-xs" />
      </div>
      <div>
        <label htmlFor="r-notes" className="block text-xs text-muted mb-1">
          توضیح
        </label>
        <input id="r-notes" name="notes" type="text" className="field-input text-xs" />
      </div>
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        ایجاد رستوران
      </button>
      {state && "error" in state && <p className="sm:col-span-4 text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="sm:col-span-4 text-xs text-success">{state.message}</p>}
    </form>
  );
}

export function AddCategoryForm({ restaurantId }: { restaurantId: string }) {
  const [state, action, pending] = useActionState(upsertCategoryAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <div>
        <label htmlFor="cat-name" className="block text-xs text-muted mb-1">
          دسته‌بندی جدید
        </label>
        <input
          id="cat-name"
          name="name"
          type="text"
          required
          placeholder="مثلاً پیتزا تک‌نفره"
          className="field-input min-h-[36px] py-1 text-xs w-52"
        />
      </div>
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        افزودن دسته
      </button>
      {state && "error" in state && <span className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}

export function AddMenuItemForm({
  restaurantId,
  categories,
}: {
  restaurantId: string;
  categories: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(upsertMenuItemAction, null);
  if (categories.length === 0) return null;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div>
          <label htmlFor="mi-cat" className="block text-xs text-muted mb-1">
            دسته *
          </label>
          <select id="mi-cat" name="categoryId" className="field-input text-xs">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="mi-fa" className="block text-xs text-muted mb-1">
            نام فارسی *
          </label>
          <input id="mi-fa" name="nameFa" type="text" required className="field-input text-xs" />
        </div>
        <div>
          <label htmlFor="mi-price" className="block text-xs text-muted mb-1">
            قیمت (تومان) *
          </label>
          <input
            id="mi-price"
            name="priceToman"
            type="text"
            dir="ltr"
            inputMode="numeric"
            required
            className="field-input text-left text-xs tabular-nums"
          />
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="mi-desc" className="block text-xs text-muted mb-1">
            توضیحات / مواد اولیه
          </label>
          <input id="mi-desc" name="description" type="text" className="field-input text-xs" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs">
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" name="available" defaultChecked className="accent-brand" />
          <span>موجود</span>
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" name="published" defaultChecked className="accent-brand" />
          <span>منتشرشده</span>
        </label>
        <button type="submit" disabled={pending} className="btn-primary btn-sm">
          {pending ? "در حال ذخیره..." : "افزودن آیتم"}
        </button>
      </div>
      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
    </form>
  );
}

export function MenuItemInlineRow({
  item,
  categories,
}: {
  item: {
    id: string;
    restaurantId: string;
    categoryId: string;
    nameFa: string;
    nameEn: string | null;
    description: string | null;
    priceToman: number;
    available: boolean;
    published: boolean;
    sortOrder: number;
    imagePath: string | null;
  };
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(upsertMenuItemAction, null);
  const [toggling, startToggle] = useTransition();

  if (editing) {
    return (
      <tr>
        <td colSpan={5} className="px-3 py-3 bg-surface-subtle">
          <form action={action} className="space-y-2.5">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="restaurantId" value={item.restaurantId} />
            <div className="grid sm:grid-cols-4 gap-2">
              <select name="categoryId" defaultValue={item.categoryId} className="field-input text-xs">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input name="nameFa" type="text" defaultValue={item.nameFa} required className="field-input text-xs" />
              <input
                name="priceToman"
                type="text"
                dir="ltr"
                inputMode="numeric"
                defaultValue={String(item.priceToman)}
                required
                className="field-input text-left text-xs tabular-nums"
              />
              <input
                name="sortOrder"
                type="number"
                defaultValue={item.sortOrder}
                className="field-input text-xs tabular-nums"
              />
            </div>
            <input
              name="description"
              type="text"
              defaultValue={item.description ?? ""}
              placeholder="توضیحات"
              className="field-input text-xs"
            />
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" name="available" defaultChecked={item.available} className="accent-brand" />
                <span>موجود</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" name="published" defaultChecked={item.published} className="accent-brand" />
                <span>منتشرشده</span>
              </label>
              <button type="submit" disabled={pending} className="btn-primary btn-sm">
                ذخیره
              </button>
              <button type="button" onClick={() => setEditing(false)} className="btn-secondary btn-sm">
                بستن
              </button>
            </div>
            {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
            {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr className="hover:bg-surface-subtle/50">
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          {item.imagePath && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.imagePath}
              alt={item.nameFa}
              width={48}
              height={32}
              loading="lazy"
              className="h-8 w-12 shrink-0 rounded-[4px] border border-border object-cover bg-surface-subtle"
            />
          )}
          <div className="min-w-0">
            <p className="font-medium text-ink-deep">{item.nameFa}</p>
            {item.description && <p className="text-[11px] text-muted">{item.description}</p>}
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap font-medium">
        {item.priceToman.toLocaleString("fa-IR")} تومان
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        <button
          type="button"
          disabled={toggling}
          onClick={() =>
            startToggle(async () => {
              await toggleMenuItemAvailabilityAction(item.id, !item.available);
              router.refresh();
            })
          }
          className={`text-xs font-medium underline-offset-2 hover:underline ${
            item.available ? "text-success" : "text-danger"
          }`}
        >
          {item.available ? "موجود" : "ناموجود"}
        </button>
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap text-xs">
        {item.published ? (
          <span className="text-ink">منتشرشده</span>
        ) : (
          <span className="text-warning">پیش‌نویس</span>
        )}
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setEditing(true)} className="text-brand hover:underline">
            ویرایش
          </button>
          <button
            type="button"
            disabled={toggling}
            onClick={() =>
              startToggle(async () => {
                await archiveMenuItemAction(item.id);
                router.refresh();
              })
            }
            className="text-danger hover:underline"
          >
            بایگانی
          </button>
        </div>
      </td>
    </tr>
  );
}

export function ImportMenuCsvForm({ restaurantId }: { restaurantId: string }) {
  const [state, action, pending] = useActionState(importMenuCsvAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="restaurantId" value={restaurantId} />
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="menuCsv" className="block text-xs text-muted mb-1">
            فایل CSV منو (ستون‌ها: category, name_fa, price_toman, description)
          </label>
          <input id="menuCsv" name="csvFile" type="file" accept=".csv,text/csv" className="field-input text-xs" />
        </div>
        <div>
          <label htmlFor="menuCsvText" className="block text-xs text-muted mb-1">
            یا چسباندن متن CSV
          </label>
          <textarea
            id="menuCsvText"
            name="csvText"
            rows={2}
            placeholder="category,name_fa,price_toman,description"
            className="field-input text-xs font-mono min-h-[44px]"
          />
        </div>
      </div>
      {state && "error" in state && <p className="text-xs text-danger">{state.error}</p>}
      {state && "ok" in state && <p className="text-xs text-success">{state.message}</p>}
      <button type="submit" disabled={pending} className="btn-secondary btn-sm">
        ورود آیتم‌ها به صورت پیش‌نویس
      </button>
    </form>
  );
}

export function ArchiveCategoryButton({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await archiveCategoryAction(categoryId);
          router.refresh();
        })
      }
      className="text-[11px] text-danger hover:underline"
    >
      بایگانی دسته
    </button>
  );
}
