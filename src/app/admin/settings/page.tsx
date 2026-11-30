import { Suspense } from "react";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton, ToneNotice } from "@/components/ui";
import { assertConfigReadyForOrdering } from "@/server/gate";
import { listRestaurants } from "@/server/services/menu";
import { toTehranDateTimeLocal } from "@/lib/format";
import { EventSettingsForm } from "./settings-form";

async function AdminSettingsContent() {
  return (
    <AdminFrame>
      {async () => {
        const [{ settings, missing }, restaurants] = await Promise.all([
          assertConfigReadyForOrdering(),
          listRestaurants(),
        ]);

        return (
          <div className="max-w-3xl space-y-6">
            <header className="pb-4 border-b border-border">
              <h1 className="text-xl font-bold text-ink-deep">تنظیمات رویداد</h1>
              <p className="text-xs text-muted mt-0.5">
                رستوران، بودجه پیش‌فرض، مهلت سفارش و اطلاعات بانکی بدون تغییر کد از اینجا مدیریت می‌شوند. منطقه زمانی: Asia/Tehran.
              </p>
            </header>

            {missing.length > 0 && (
              <ToneNotice tone="warning" title="تنظیمات ناقص">
                قبل از باز کردن ثبت سفارش، این موارد را کامل کنید: {missing.join("، ")}.
              </ToneNotice>
            )}

            <EventSettingsForm
              settings={{
                title: settings.title,
                location: settings.location,
                restaurantId: settings.restaurantId,
                defaultBudgetToman: settings.defaultBudgetToman,
                groupSizeLimit: settings.groupSizeLimit,
                bankCardNumber: settings.bankCardNumber,
                bankSheba: settings.bankSheba,
                bankAccountHolder: settings.bankAccountHolder,
                bankName: settings.bankName,
                announcement: settings.announcement,
                orderingOpen: settings.orderingOpen,
              }}
              restaurants={restaurants.map((r) => ({
                id: r.id,
                name: r.name,
                branch: r.branch,
              }))}
              eventAtLocal={toTehranDateTimeLocal(settings.eventAt)}
              deadlineLocal={toTehranDateTimeLocal(settings.orderingDeadlineAt)}
            />
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
