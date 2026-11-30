import { Suspense } from "react";
import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { EmptyState, PageSkeleton } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { markNotificationsReadAction } from "@/app/actions/participant";
import { formatJalaliShort } from "@/lib/format";

async function NotificationsContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const list = await prisma.notification.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: 60,
        });
        const hasUnread = list.some((n) => !n.readAt);

        return (
          <div className="mx-auto max-w-2xl space-y-5">
            <header className="pb-3 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">اعلان‌ها</h1>
                <p className="text-xs text-muted mt-0.5">دعوت‌نامه‌ها، وضعیت رسیدها و تغییرات سفارش</p>
              </div>
              {hasUnread && (
                <form action={markNotificationsReadAction}>
                  <button type="submit" className="btn-secondary btn-sm">
                    <CheckCheck className="h-4 w-4 text-muted" aria-hidden="true" />
                    <span>علامت‌گذاری همه به عنوان خوانده‌شده</span>
                  </button>
                </form>
              )}
            </header>

            {list.length === 0 ? (
              <EmptyState
                title="اعلانی وجود ندارد"
                description="وقتی دعوت‌نامه‌ای دریافت کنید یا رسید پرداختتان بررسی شود، اینجا نمایش داده می‌شود."
              />
            ) : (
              <div className="surface divide-y divide-border">
                {list.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3.5 flex items-start justify-between gap-4 ${
                      !n.readAt ? "bg-brand-soft/45" : ""
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-ink-deep flex items-center gap-2">
                        {!n.readAt && (
                          <span aria-label="خوانده‌نشده" className="h-2 w-2 rounded-full bg-brand shrink-0" />
                        )}
                        <span>{n.title}</span>
                      </p>
                      <p className="text-xs text-muted leading-relaxed">{n.body}</p>
                      <p className="text-[11px] text-faint pt-0.5">{formatJalaliShort(n.createdAt)}</p>
                    </div>
                    {n.href && (
                      <Link href={n.href} className="btn-secondary btn-sm shrink-0">
                        مشاهده
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotificationsContent />
    </Suspense>
  );
}
