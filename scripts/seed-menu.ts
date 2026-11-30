import "dotenv/config";
import { MEYKHOSH_SOURCE, meykhoshImageFor } from "../src/lib/data/meykhosh-menu";
import { seedMeykhoshIfNeeded } from "../src/server/services/menu";
import { DEFAULT_EVENT_SETTINGS } from "../src/lib/data/default-settings";
import { getSettings } from "../src/server/gate";
import { prisma } from "../src/lib/prisma";

async function main() {
  const restaurant = await seedMeykhoshIfNeeded({ publish: true });
  // Sync local food photos for all existing Kashani menu items without altering orders or prices
  const items = await prisma.menuItem.findMany({
    where: { restaurantId: restaurant.id, archivedAt: null },
    select: { id: true, nameFa: true, imagePath: true },
  });
  let photosUpdated = 0;
  for (const it of items) {
    const img = meykhoshImageFor(it.nameFa);
    if (img && it.imagePath !== img) {
      await prisma.menuItem.update({ where: { id: it.id }, data: { imagePath: img } });
      photosUpdated += 1;
    }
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
    `Active menu updated: ${restaurant.name} (${restaurant.branch}) — ${catCount} categories, ${itemCount} items (${availCount} available, ${withPhotoCount} with photos, ${photosUpdated} updated).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
