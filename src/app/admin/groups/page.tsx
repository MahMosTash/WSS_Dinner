import { Suspense } from "react";
import Link from "next/link";
import { AdminFrame } from "@/components/admin-frame";
import { EmptyState, OrderStatusLabel, PageSkeleton } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { loadOrderBundle } from "@/server/order-context";
import { faNum, toman } from "@/lib/format";
import { AdminResolveMembershipForm, AdminTransferOwner } from "./groups-admin-client";

async function AdminGroupsContent() {
  return (
    <AdminFrame>
      {async () => {
        const [groups, allUsers] = await Promise.all([
          prisma.dinnerGroup.findMany({
            where: { archivedAt: null },
            include: {
              owner: true,
              memberships: { include: { user: { include: { participation: true } } } },
              order: true,
            },
            orderBy: { createdAt: "asc" },
          }),
          prisma.user.findMany({
            where: { accountStatus: "ACTIVE" },
            include: { membership: { include: { group: true } } },
            orderBy: { displayName: "asc" },
          }),
        ]);

        const enriched = [];
        for (const g of groups) {
          const bundle = g.order ? await loadOrderBundle(g.order.id) : null;
          enriched.push({ group: g, bundle });
        }

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border">
              <h1 className="text-xl font-bold text-ink-deep">مدیریت گروه‌ها</h1>
              <p className="text-xs text-muted mt-0.5">
                {faNum(groups.length)} گروه فعال · تغییرات عضویت در موارد دارای پرداخت از پایین صفحه انجام و ثبت وقایع می‌شود.
              </p>
            </header>

            {enriched.length === 0 ? (
              <EmptyState
                title="گروه فعالی وجود ندارد"
                description="شرکت‌کنندگان هنوز گروهی نساخته‌اند."
              />
            ) : (
              <div className="space-y-4">
                {enriched.map(({ group, bundle }) => (
                  <article key={group.id} className="surface p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-ink-deep">
                          {group.name}{" "}
                          <span className="text-xs font-normal text-muted">
                            ({group.visibility === "PUBLIC" ? "عمومی" : "خصوصی"})
                          </span>
                        </h2>
                        <p className="text-xs text-muted">
                          اعضا: {group.memberships.map((m) => m.user.displayName).join("، ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {bundle && <OrderStatusLabel status={bundle.status} />}
                        {bundle && (
                          <Link
                            href={`/admin/orders/${bundle.order.id}`}
                            className="btn-secondary btn-sm"
                          >
                            مشاهده سفارش
                          </Link>
                        )}
                      </div>
                    </div>

                    {bundle && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-[6px] bg-surface-subtle p-3 text-xs tabular-nums">
                        <div>
                          <span className="text-muted block">نفرات</span>
                          <strong>
                            {faNum(bundle.counts.originalParticipants)} + {faNum(bundle.counts.plusOnes)} همراه
                          </strong>
                        </div>
                        <div>
                          <span className="text-muted block">بودجه تجمیعی</span>
                          <strong>{toman(bundle.money.allocatedBudget)}</strong>
                        </div>
                        <div>
                          <span className="text-muted block">جمع نهایی (با مالیات)</span>
                          <strong>{toman(bundle.money.orderTotal)}</strong>
                        </div>
                        <div>
                          <span className="text-muted block">مانده پرداخت</span>
                          <strong className={bundle.money.outstandingPayment > 0 ? "text-accent" : ""}>
                            {toman(bundle.money.outstandingPayment)}
                          </strong>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-border">
                      <AdminTransferOwner
                        groupId={group.id}
                        currentOwnerId={group.ownerId}
                        members={group.memberships.map((m) => ({
                          userId: m.userId,
                          displayName: m.user.displayName,
                        }))}
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}

            <section className="surface p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-ink-deep">حل‌وفصل استثنایی عضویت گروه</h2>
                <p className="text-xs text-muted mt-0.5">
                  برای جابه‌جایی یا خروج کاربرانی که به دلیل ثبت پرداخت امکان تغییر خودکار ندارند. سفارش‌های مرتبط بازگشایی و تعهد بازپرداخت بازمحاسبه می‌شود.
                </p>
              </div>
              <AdminResolveMembershipForm
                users={allUsers.map((u) => ({
                  id: u.id,
                  displayName: u.displayName,
                  currentGroup: u.membership?.group.name ?? null,
                }))}
                groups={groups.map((g) => ({ id: g.id, name: g.name }))}
              />
            </section>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminGroupsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminGroupsContent />
    </Suspense>
  );
}
