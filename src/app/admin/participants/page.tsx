import { Suspense } from "react";
import Link from "next/link";
import { AdminFrame } from "@/components/admin-frame";
import { PageSkeleton } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { effectiveBudget, getSettings } from "@/server/gate";
import { faNum, formatJalaliShort, toman } from "@/lib/format";
import { ImportCsvForm, ManualUserForm, ParticipantRowEditor } from "./participants-client";

const ATT_LABEL = {
  ATTENDING: "حاضر",
  NOT_ATTENDING: "عدم حضور",
  PENDING: "نامشخص",
} as const;

async function AdminParticipantsContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; att?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q ?? "";
  const att = sp.att ?? "ALL";
  return (
    <AdminFrame>
      {async () => {
        const [users, settings, recentJobs] = await Promise.all([
          prisma.user.findMany({
            include: {
              participation: true,
              membership: { include: { group: true } },
              individualOrder: true,
            },
            orderBy: [{ role: "asc" }, { displayName: "asc" }],
          }),
          getSettings(),
          prisma.importJob.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
        ]);

        const query = q.trim().toLowerCase();
        const filtered = users.filter((u) => {
          const uAtt = u.participation?.attendance ?? "PENDING";
          if (att && att !== "ALL" && uAtt !== att) return false;
          if (query) {
            const hay = `${u.displayName} ${u.username} ${u.telegramUsername ?? ""} ${u.membership?.group.name ?? ""}`.toLowerCase();
            if (!hay.includes(query)) return false;
          }
          return true;
        });

        return (
          <div className="space-y-6">
            <header className="pb-4 border-b border-border flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-ink-deep">مدیریت شرکت‌کنندگان</h1>
                <p className="text-xs text-muted mt-0.5">
                  نمایش {faNum(filtered.length)} از {faNum(users.length)} حساب
                </p>
              </div>

              <search>
                <form method="GET" action="/admin/participants" className="flex items-center gap-1.5">
                  <input type="hidden" name="att" value={att} />
                  <label htmlFor="p-search" className="sr-only">
                    جست‌وجوی شرکت‌کننده
                  </label>
                  <input
                    id="p-search"
                    name="q"
                    type="search"
                    defaultValue={q}
                    placeholder="نام، نام کاربری یا تلگرام..."
                    className="field-input min-h-[36px] py-1 text-xs w-52"
                  />
                  <button type="submit" className="btn-secondary btn-sm">
                    جست‌وجو
                  </button>
                </form>
              </search>
            </header>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { key: "ALL", label: "همه" },
                  { key: "ATTENDING", label: "حاضرین" },
                  { key: "PENDING", label: "نامشخص" },
                  { key: "NOT_ATTENDING", label: "عدم حضور" },
                ] as const
              ).map((f) => (
                <Link
                  key={f.key}
                  href={`/admin/participants?att=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                  className={`rounded-[6px] px-3 py-1.5 text-xs font-medium border ${
                    att === f.key
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </Link>
              ))}
            </div>

            {/* Table */}
            <div className="surface overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-muted">
                    <th className="px-3 py-2.5 font-semibold">نام</th>
                    <th className="px-3 py-2.5 font-semibold">نام کاربری / تلگرام</th>
                    <th className="px-3 py-2.5 font-semibold">حضور / همراه</th>
                    <th className="px-3 py-2.5 font-semibold">گروه</th>
                    <th className="px-3 py-2.5 font-semibold">بودجه</th>
                    <th className="px-3 py-2.5 font-semibold">حساب</th>
                    <th className="px-3 py-2.5 font-semibold">مدیریت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((u) => {
                    const uAtt = u.participation?.attendance ?? "PENDING";
                    const budget = effectiveBudget(u, settings.defaultBudgetToman);
                    return (
                      <tr key={u.id} className={u.accountStatus === "DISABLED" ? "opacity-55" : ""}>
                        <td className="px-3 py-3 font-medium text-ink-deep">
                          {u.displayName}
                          {u.role === "ADMIN" && (
                            <span className="mr-1.5 text-[10px] font-semibold text-brand">(مدیر)</span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px]" dir="ltr">
                          <div>{u.username}</div>
                          {u.telegramUsername && <div className="text-faint">@{u.telegramUsername}</div>}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {ATT_LABEL[uAtt]}
                          {u.participation?.plusOne ? " + همراه" : ""}
                        </td>
                        <td className="px-3 py-3">
                          {u.membership ? u.membership.group.name : "فردی"}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                          {toman(budget)}
                          {u.assignedBudgetToman != null && (
                            <span className="block text-[10px] text-brand">اختصاصی</span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {u.accountStatus === "ACTIVE" ? (
                            <span className="text-success">فعال</span>
                          ) : (
                            <span className="text-danger">غیرفعال</span>
                          )}
                          {u.mustChangePassword && (
                            <span className="block text-[10px] text-warning">رمز موقت</span>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <ParticipantRowEditor
                            user={{
                              id: u.id,
                              displayName: u.displayName,
                              assignedBudgetToman: u.assignedBudgetToman,
                              accountStatus: u.accountStatus,
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Manual creation */}
            <section className="surface p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ink-deep">افزودن دستی شرکت‌کننده</h2>
              <ManualUserForm />
            </section>

            {/* CSV & Telegram import */}
            <section className="surface p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-ink-deep">ورود گروهی شرکت‌کنندگان (CSV / تلگرام)</h2>
                <p className="text-xs text-muted mt-0.5">
                  ورود از تلگرام به‌صورت فقط‌خواندنی و ایزوله از طریق اسکریپت <code>tools/telegram_import.py</code> انجام می‌شود تا نشست تلگرام هرگز وارد وب‌اپلیکیشن نشود. اجرای مجدد ورود تکراری ایجاد نمی‌کند و رمز عبور فعلی کاربران را بازنویسی نمی‌کند.
                </p>
              </div>
              <ImportCsvForm />

              {recentJobs.length > 0 && (
                <div className="pt-3 border-t border-border">
                  <p className="text-xs font-medium text-muted mb-1.5">آخرین عملیات‌های ورود</p>
                  <ul className="space-y-1 text-xs text-muted">
                    {recentJobs.map((j) => (
                      <li key={j.id} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {j.source} — {faNum(j.createdCount)} جدید، {faNum(j.updatedCount)} به‌روز،{" "}
                          {faNum(j.skippedCount)} ردشده
                          {j.notes ? ` (${j.notes})` : ""}
                        </span>
                        <span className="text-faint">{formatJalaliShort(j.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        );
      }}
    </AdminFrame>
  );
}

export default function AdminParticipantsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; att?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminParticipantsContent searchParams={searchParams} />
    </Suspense>
  );
}
