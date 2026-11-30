import { Suspense } from "react";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { formatJalaliShort } from "@/lib/format";

async function AdminAuditContent() {
  return (
    <AdminFrame>
      {async () => {
        const logs = await prisma.auditLog.findMany({
          include: { actor: true },
          orderBy: { createdAt: "desc" },
          take: 120,
        });

        return (
          <div className="space-y-5">
            <header className="pb-4 border-b border-border">
              <h1 className="text-xl font-bold text-ink-deep">گزارش وقایع و ممیزی</h1>
              <p className="text-xs text-muted mt-0.5">
                ثبت خودکار تغییرات مالی، تأیید/رد پرداخت‌ها، اصلاحات مدیریتی و تغییرات تنظیمات
              </p>
            </header>

            <div className="surface overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-muted">
                    <th className="px-3 py-2.5 font-semibold">زمان</th>
                    <th className="px-3 py-2.5 font-semibold">انجام‌دهنده</th>
                    <th className="px-3 py-2.5 font-semibold">عملیات</th>
                    <th className="px-3 py-2.5 font-semibold">موجودیت</th>
                    <th className="px-3 py-2.5 font-semibold">جزئیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2.5 whitespace-nowrap text-muted tabular-nums">
                        {formatJalaliShort(log.createdAt)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-medium text-ink-deep">
                        {log.actor ? `${log.actor.displayName} (${log.actor.username})` : "سیستم"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]" dir="ltr">
                        {log.action}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted" dir="ltr">
                        {log.entityType}
                        {log.entityId ? `:${log.entityId.slice(0, 10)}` : ""}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-faint max-w-[300px] truncate" dir="ltr">
                        {log.payload ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminAuditPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminAuditContent />
    </Suspense>
  );
}
