import { prisma } from "@/lib/prisma";
import { Errors } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { notifyMany } from "@/lib/notify";
import { MEYKHOSH_ITEMS, MEYKHOSH_SOURCE, meykhoshImageFor } from "@/lib/data/meykhosh-menu";
import { loadOrderBundle, syncRefundObligation } from "@/server/order-context";
import { toman } from "@/lib/format";
import type { User } from "@prisma/client";

export async function publishedMenu() {
  const settings = await prisma.eventSettings.findUnique({ where: { id: "default" } });
  if (!settings?.restaurantId) {
    return { restaurant: null, categories: [] as Awaited<ReturnType<typeof groupedMenu>> };
  }
  const restaurant = await prisma.restaurant.findUnique({ where: { id: settings.restaurantId } });
  const categories = await groupedMenu(settings.restaurantId, true);
  return { restaurant, categories };
}

export async function groupedMenu(restaurantId: string, publishedOnly: boolean) {
  const categories = await prisma.menuCategory.findMany({
    where: { restaurantId, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      items: {
        where: {
          archivedAt: null,
          ...(publishedOnly ? { published: true } : {}),
        },
        orderBy: [{ sortOrder: "asc" }, { nameFa: "asc" }],
      },
    },
  });
  return categories.filter((c) => c.items.length > 0 || !publishedOnly);
}

export async function listRestaurants() {
  return prisma.restaurant.findMany({
    include: {
      _count: {
        select: {
          categories: { where: { archivedAt: null } },
          items: { where: { archivedAt: null } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function createRestaurant(
  admin: User,
  input: { name: string; branch?: string; notes?: string; source?: string },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const name = input.name.trim();
  if (name.length < 2) throw Errors.invalid("نام رستوران حداقل ۲ کاراکتر باشد.");
  const restaurant = await prisma.restaurant.create({
    data: {
      name,
      branch: input.branch?.trim() || null,
      notes: input.notes?.trim() || null,
      source: input.source?.trim() || null,
      pricesVerified: false,
    },
  });
  await audit({
    actorId: admin.id,
    action: "restaurant.create",
    entityType: "restaurant",
    entityId: restaurant.id,
    payload: { name, branch: input.branch ?? null },
  });
  return restaurant;
}

export async function updateRestaurantMeta(
  admin: User,
  restaurantId: string,
  input: { name?: string; branch?: string; notes?: string; pricesVerified?: boolean },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const updated = await prisma.restaurant.update({
    where: { id: restaurantId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.branch !== undefined ? { branch: input.branch.trim() || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
      ...(input.pricesVerified !== undefined ? { pricesVerified: input.pricesVerified } : {}),
    },
  });
  await audit({
    actorId: admin.id,
    action: "restaurant.update",
    entityType: "restaurant",
    entityId: restaurantId,
    payload: input,
  });
  return updated;
}

export async function upsertCategory(
  admin: User,
  input: { id?: string; restaurantId: string; name: string; sortOrder?: number },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const name = input.name.trim();
  if (name.length < 2) throw Errors.invalid("نام دسته‌بندی را وارد کنید.");
  const cat = input.id
    ? await prisma.menuCategory.update({
        where: { id: input.id },
        data: { name, ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}) },
      })
    : await prisma.menuCategory.create({
        data: {
          restaurantId: input.restaurantId,
          name,
          sortOrder:
            input.sortOrder ?? (await prisma.menuCategory.count({ where: { restaurantId: input.restaurantId } })),
        },
      });
  await audit({
    actorId: admin.id,
    action: input.id ? "menu.category_update" : "menu.category_create",
    entityType: "menuCategory",
    entityId: cat.id,
  });
  return cat;
}

export async function archiveCategory(admin: User, categoryId: string) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  await prisma.menuCategory.update({
    where: { id: categoryId },
    data: { archivedAt: new Date() },
  });
  await audit({
    actorId: admin.id,
    action: "menu.category_archive",
    entityType: "menuCategory",
    entityId: categoryId,
  });
}

/**
 * Creates or updates a menu item.
 *
 * Price-change policy:
 * - Finalized orders NEVER have their historical unitPriceToman altered.
 * - Unfinalized (draft) orders containing this item have their snapshot updated
 *   to the new price, refund obligations synced, and members notified.
 */
export async function upsertMenuItem(
  admin: User,
  input: {
    id?: string;
    restaurantId: string;
    categoryId: string;
    nameFa: string;
    nameEn?: string;
    description?: string;
    priceToman: number;
    available: boolean;
    published: boolean;
    sortOrder: number;
    imagePath?: string | null;
  },
) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const nameFa = input.nameFa.trim();
  if (nameFa.length < 2) throw Errors.invalid("نام فارسی غذا را وارد کنید.");
  if (!Number.isInteger(input.priceToman) || input.priceToman < 0) {
    throw Errors.invalid("قیمت باید عدد صحیح نامنفی به تومان باشد.");
  }

  const prev = input.id ? await prisma.menuItem.findUnique({ where: { id: input.id } }) : null;

  const data = {
    restaurantId: input.restaurantId,
    categoryId: input.categoryId,
    nameFa,
    nameEn: input.nameEn?.trim() || null,
    description: input.description?.trim() || null,
    priceToman: input.priceToman,
    available: input.available,
    published: input.published,
    sortOrder: input.sortOrder,
    ...(input.imagePath !== undefined ? { imagePath: input.imagePath } : {}),
  };

  const item = input.id
    ? await prisma.menuItem.update({ where: { id: input.id }, data })
    : await prisma.menuItem.create({ data });

  let updatedDraftOrders = 0;

  if (prev && prev.priceToman !== input.priceToman) {
    // Only update non-finalized orders; finalized orders keep their locked snapshot price!
    const draftOrderItems = await prisma.orderItem.findMany({
      where: {
        menuItemId: item.id,
        order: { finalizedAt: null },
      },
      include: { order: true },
    });

    const affectedOrderIds = new Set<string>();
    for (const oi of draftOrderItems) {
      await prisma.orderItem.update({
        where: { id: oi.id },
        data: { unitPriceToman: input.priceToman },
      });
      affectedOrderIds.add(oi.orderId);
    }
    updatedDraftOrders = affectedOrderIds.size;

    for (const oid of affectedOrderIds) {
      const bundle = await loadOrderBundle(oid);
      if (bundle) {
        await syncRefundObligation(bundle.order, bundle.money.overpayment);
        await notifyMany(
          bundle.members.map((m) => m.userId),
          {
            title: "تغییر قیمت در منو",
            body: `قیمت «${item.nameFa}» از ${toman(prev.priceToman)} به ${toman(input.priceToman)} تغییر کرد و سفارش پیش‌نویس شما به‌روز شد.`,
            href: "/order",
          },
        );
      }
    }
  }

  await audit({
    actorId: admin.id,
    action: input.id ? "menu.update" : "menu.create",
    entityType: "menuItem",
    entityId: item.id,
    payload: {
      oldPrice: prev?.priceToman ?? null,
      newPrice: input.priceToman,
      updatedDraftOrders,
    },
  });
  return item;
}

export async function archiveMenuItem(admin: User, itemId: string) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  await prisma.menuItem.update({
    where: { id: itemId },
    data: { archivedAt: new Date(), available: false, published: false },
  });
  await audit({
    actorId: admin.id,
    action: "menu.archive",
    entityType: "menuItem",
    entityId: itemId,
  });
}

export async function toggleMenuItemAvailability(admin: User, itemId: string, available: boolean) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const item = await prisma.menuItem.update({
    where: { id: itemId },
    data: { available },
  });
  await audit({
    actorId: admin.id,
    action: "menu.availability",
    entityType: "menuItem",
    entityId: itemId,
    payload: { available },
  });
  return item;
}

export async function setRestaurantPublished(admin: User, restaurantId: string, published: boolean) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const res = await prisma.menuItem.updateMany({
    where: { restaurantId, archivedAt: null },
    data: { published },
  });
  await audit({
    actorId: admin.id,
    action: published ? "menu.publish_all" : "menu.unpublish_all",
    entityType: "restaurant",
    entityId: restaurantId,
    payload: { count: res.count },
  });
  return res.count;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function importMenuCsv(admin: User, restaurantId: string, text: string) {
  if (admin.role !== "ADMIN") throw Errors.forbidden();
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length < 2) throw Errors.invalid("فایل منو خالی است.");
  const header = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = col(["name_fa", "name", "نام"]);
  const iCat = col(["category", "دسته"]);
  const iPrice = col(["price_toman", "price", "قیمت"]);
  const iDesc = col(["description", "توضیح"]);
  const iEn = col(["name_en", "english"]);
  const iAvail = col(["available", "موجود"]);

  if (iName < 0 || iCat < 0 || iPrice < 0) {
    throw Errors.invalid("ستون‌های name_fa، category و price_toman الزامی هستند.");
  }

  let created = 0;
  let skipped = 0;

  for (const line of lines.slice(1)) {
    const cols = splitCsvLine(line);
    const nameFa = cols[iName] ?? "";
    const categoryName = cols[iCat] ?? "";
    const priceRaw = (cols[iPrice] ?? "")
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[,٬\s]/g, "");
    const price = Number(priceRaw);
    if (!nameFa || !categoryName || !Number.isInteger(price) || price < 0) {
      skipped += 1;
      continue;
    }
    let category = await prisma.menuCategory.findFirst({
      where: { restaurantId, name: categoryName, archivedAt: null },
    });
    if (!category) {
      const count = await prisma.menuCategory.count({ where: { restaurantId } });
      category = await prisma.menuCategory.create({
        data: { restaurantId, name: categoryName, sortOrder: count },
      });
    }
    const availRaw = iAvail >= 0 ? (cols[iAvail] ?? "").toLowerCase() : "";
    const available = availRaw === "false" || availRaw === "0" || availRaw === "خیر" ? false : true;

    await prisma.menuItem.create({
      data: {
        restaurantId,
        categoryId: category.id,
        nameFa,
        nameEn: iEn >= 0 ? cols[iEn] || null : null,
        description: iDesc >= 0 ? cols[iDesc] || null : null,
        priceToman: price,
        available,
        published: false,
        sortOrder: created,
      },
    });
    created += 1;
  }

  await audit({
    actorId: admin.id,
    action: "menu.csv_import",
    entityType: "restaurant",
    entityId: restaurantId,
    payload: { created, skipped },
  });
  return { created, skipped };
}

export async function seedMeykhoshIfNeeded(opts?: { publish?: boolean }) {
  const existing = await prisma.restaurant.findFirst({
    where: { name: MEYKHOSH_SOURCE.restaurant, branch: MEYKHOSH_SOURCE.branch },
  });
  if (existing) return existing;
  const restaurant = await prisma.restaurant.create({
    data: {
      name: MEYKHOSH_SOURCE.restaurant,
      branch: MEYKHOSH_SOURCE.branch,
      source: MEYKHOSH_SOURCE.source,
      sourceFetchedAt: new Date(`${MEYKHOSH_SOURCE.fetchedAt}T12:00:00+03:30`),
      pricesVerified: MEYKHOSH_SOURCE.pricesVerified,
      notes: MEYKHOSH_SOURCE.notes,
    },
  });
  const cats = new Map<string, string>();
  let catOrder = 0;
  let itemOrder = 0;
  for (const item of MEYKHOSH_ITEMS) {
    let catId = cats.get(item.category);
    if (!catId) {
      const cat = await prisma.menuCategory.create({
        data: { restaurantId: restaurant.id, name: item.category, sortOrder: catOrder++ },
      });
      catId = cat.id;
      cats.set(item.category, catId);
    }
    await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: catId,
        nameFa: item.nameFa,
        description: item.description ?? null,
        priceToman: item.priceToman,
        available: item.available ?? true,
        published: opts?.publish ?? false,
        imagePath: item.imagePath ?? meykhoshImageFor(item.nameFa),
        sortOrder: itemOrder++,
      },
    });
  }
  return restaurant;
}

export { MEYKHOSH_SOURCE };
