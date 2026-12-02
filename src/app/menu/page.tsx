import { Suspense } from "react";
import Link from "next/link";
import { ParticipantFrame } from "@/components/participant-frame";
import { EmptyState, PageSkeleton, ToneNotice } from "@/components/ui";
import { publishedMenu } from "@/server/services/menu";
import { myOrder } from "@/server/services/orders";
import { getParticipation } from "@/server/services/participation";
import { getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { MenuBrowser } from "./menu-browser";

async function MenuContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const [{ restaurant, categories }, orderData, participation, settings] = await Promise.all([
          publishedMenu(),
          myOrder(user),
          getParticipation(user.id),
          getSettings(),
        ]);

        const writable = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });

        let lockReason: string | null = null;
        if (!writable) {
          lockReason = settings.orderingOpen
            ? "مهلت ثبت سفارش به پایان رسیده است؛ منو فقط جهت مشاهده نمایش داده می‌شود."
            : "ثبت سفارش در حال حاضر متوقف است.";
        } else if (participation.attendance !== "ATTENDING" && user.role !== "ADMIN") {
          lockReason = "برای انتخاب غذا ابتدا باید حضور خود در شام را در بخش پروفایل تأیید کنید.";
        }

        const initialQuantities: Record<string, number> = {};
        for (const item of orderData.bundle.order.items) {
          if (item.quantity > 0) initialQuantities[item.menuItemId] = item.quantity;
        }

        return (
          <div className="space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">
                  منوی رستوران{restaurant ? ` — ${restaurant.name}` : ""}
                </h1>
                {restaurant?.branch && (
                  <p className="text-xs text-muted mt-0.5">
                    شعبه {restaurant.branch} · ۱۰٪ مالیات بر ارزش افزوده به جمع نهایی فاکتور اضافه می‌شود.
                  </p>
                )}
                {!restaurant?.branch && (
                  <p className="text-xs text-muted mt-0.5">
                    ۱۰٪ مالیات بر ارزش افزوده به جمع نهایی فاکتور اضافه می‌شود.
                  </p>
                )}
              </div>
              {orderData.kind === "GROUP" && (
                <Link
                  href={`/groups/${orderData.groupId}`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  سفارش مشترک گروه «{orderData.groupName}»
                </Link>
              )}
            </header>

            {restaurant && !restaurant.pricesVerified && (
              <ToneNotice tone="warning" title="یادآوری درباره قیمت‌ها">
                برخی قیمت‌ها هنوز به صورت نهایی با شعبه تطبیق داده نشده‌اند. در صورت تغییر قیمت، به شما اطلاع داده می‌شود.
              </ToneNotice>
            )}

            {!restaurant || categories.length === 0 ? (
              <EmptyState
                title="منو هنوز منتشر نشده است"
                description="برگزارکننده پس از تأیید نهایی رستوران و قیمت‌ها، منوی شام را منتشر خواهد کرد."
                action={
                  <Link href="/" className="btn-secondary">
                    بازگشت به خانه
                  </Link>
                }
              />
            ) : (
              <MenuBrowser
                categories={categories.map((c) => ({
                  id: c.id,
                  name: c.name,
                  items: c.items.map((i) => ({
                    id: i.id,
                    nameFa: i.nameFa,
                    nameEn: i.nameEn,
                    description: i.description,
                    priceToman: i.priceToman,
                    available: i.available,
                    imagePath: i.imagePath,
                  })),
                }))}
                initialQuantities={initialQuantities}
                initialVersion={orderData.bundle.order.version}
                allocatedBudget={orderData.bundle.money.allocatedBudget}
                approvedCredit={orderData.bundle.money.approvedCredit}
                canOrder={lockReason === null}
                lockReason={lockReason}
              />
            )}
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MenuContent />
    </Suspense>
  );
}
