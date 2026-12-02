import "dotenv/config";
import { MEYKHOSH_ITEMS, MEYKHOSH_SOURCE, meykhoshImageFor } from "../src/lib/data/meykhosh-menu";
import { seedMeykhoshIfNeeded } from "../src/server/services/menu";
import { DEFAULT_EVENT_SETTINGS } from "../src/lib/data/default-settings";
import { getSettings } from "../src/server/gate";
import { prisma } from "../src/lib/prisma";

function normalizeName(name: string) {
  return name.replace(/\s+/g, " ").trim();
}

async function main() {
  const restaurant = await seedMeykhoshIfNeeded({ publish: true });
  const targetFetchedAt = new Date(`${MEYKHOSH_SOURCE.fetchedAt}T12:00:00+03:30`);
  const shouldSyncPrices =
    process.argv.includes("--force-prices") ||
    !restaurant.sourceFetchedAt ||
    restaurant.sourceFetchedAt.getTime() < targetFetchedAt.getTime();

  const catalogByName = new Map(MEYKHOSH_ITEMS.map((i) => [normalizeName(i.nameFa), i]));

  // Sync local food photos and (when a newer Delino snapshot is shipped) menu prices
  const items = await prisma.menuItem.findMany({
    where: { restaurantId: restaurant.id, archivedAt: null },
    select: { id: true, nameFa: true, priceToman: true, imagePath: true },
  });
  let photosUpdated = 0;
  let pricesUpdated = 0;
  let draftOrderItemsUpdated = 0;
  for (const it of items) {
    const img = meykhoshImageFor(it.nameFa);
    const catalog = catalogByName.get(normalizeName(it.nameFa));
    const nextPrice =
      shouldSyncPrices && catalog && catalog.priceToman !== it.priceToman
        ? catalog.priceToman
        : null;
    const nextImg = img && it.imagePath !== img ? img : null;

    if (nextImg || nextPrice !== null) {
      await prisma.menuItem.update({
        where: { id: it.id },
        data: {
          ...(nextImg ? { imagePath: nextImg } : {}),
          ...(nextPrice !== null ? { priceToman: nextPrice } : {}),
        },
      });
      if (nextImg) photosUpdated += 1;
      if (nextPrice !== null) {
        pricesUpdated += 1;
        // Policy: keep finalized orders locked, update non-finalized draft order items
        const res = await prisma.orderItem.updateMany({
          where: {
            menuItemId: it.id,
            order: { finalizedAt: null },
          },
          data: { unitPriceToman: nextPrice },
        });
        draftOrderItemsUpdated += res.count;
      }
    }
  }
  if (shouldSyncPrices) {
    await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: { sourceFetchedAt: targetFetchedAt },
    });
  }
  const settings = await getSettings();
  await prisma.eventSettings.update({
    where: { id: "default" },
    data: {
      restaurantId: settings.restaurantId ?? restaurant.id,
      location:
        settings.location ??
        `رستوران ${MEYKHOSH_SOURCE.restaurant} — شعبه ${MEYKHOSH_SOURCE.branch} (${MEYKHOSH_SOURCE.address})`,
      eventAt: settings.eventAt ?? DEFAULT_EVENT_SETTINGS.eventAt,
      defaultBudgetToman: settings.defaultBudgetToman ?? DEFAULT_EVENT_SETTINGS.defaultBudgetToman,
      orderingDeadlineAt: settings.orderingDeadlineAt ?? DEFAULT_EVENT_SETTINGS.orderingDeadlineAt,
      bankCardNumber: settings.bankCardNumber ?? DEFAULT_EVENT_SETTINGS.bankCardNumber,
      bankAccountHolder: settings.bankAccountHolder ?? DEFAULT_EVENT_SETTINGS.bankAccountHolder,
      bankName: settings.bankName ?? DEFAULT_EVENT_SETTINGS.bankName,
    },
  });
  // Clean up old unpublished Sadat Abad draft if no orders reference its items
  const oldDrafts = await prisma.restaurant.findMany({
    where: { id: { not: restaurant.id }, branch: "سعادت‌آباد" },
    include: { items: { include: { _count: { select: { orderItems: true } } } } },
  });
  for (const old of oldDrafts) {
    const used = old.items.some((i) => i._count.orderItems > 0);
    if (!used) {
      await prisma.restaurant.delete({ where: { id: old.id } });
    }
  }
  const [catCount, itemCount, availCount, withPhotoCount] = await Promise.all([
    prisma.menuCategory.count({ where: { restaurantId: restaurant.id, archivedAt: null } }),
    prisma.menuItem.count({ where: { restaurantId: restaurant.id, archivedAt: null } }),
    prisma.menuItem.count({ where: { restaurantId: restaurant.id, archivedAt: null, available: true } }),
    prisma.menuItem.count({
      where: { restaurantId: restaurant.id, archivedAt: null, imagePath: { not: null } },
    }),
  ]);
  console.log(
    `Active menu synced (${MEYKHOSH_SOURCE.fetchedAt}): ${restaurant.name} (${restaurant.branch}) — ${catCount} categories, ${itemCount} items (${availCount} available, ${withPhotoCount} with photos, ${pricesUpdated} prices updated, ${draftOrderItemsUpdated} draft order items updated, ${photosUpdated} photos updated).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
