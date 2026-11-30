import { Suspense } from "react";
import Link from "next/link";
import { KeyRound, LogOut } from "lucide-react";
import { ParticipantFrame } from "@/components/participant-frame";
import { LedgerRow, PageSkeleton } from "@/components/ui";
import { getParticipation } from "@/server/services/participation";
import { effectiveBudget, getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { logoutAction } from "@/app/actions/auth";
import { toman } from "@/lib/format";
import { AttendanceForm } from "./profile-client";

async function ProfileContent() {
  return (
    <ParticipantFrame>
      {async (user) => {
        const [participation, settings] = await Promise.all([
          getParticipation(user.id),
          getSettings(),
        ]);
        const canEdit = participantMutationsAllowed({
          now: new Date(),
          deadline: settings.orderingDeadlineAt,
          orderingOpen: settings.orderingOpen,
          isAdmin: user.role === "ADMIN",
        });
        const budget = effectiveBudget(user, settings.defaultBudgetToman);

        return (
          <div className="mx-auto max-w-xl space-y-6">
            <header className="pb-3 border-b border-border">
              <h1 className="text-xl font-bold text-ink-deep">حساب کاربری</h1>
              <p className="text-xs text-muted mt-0.5">اطلاعات شخصی، حضور در شام و امنیت حساب</p>
            </header>

            <section className="surface p-5">
              <dl>
                <LedgerRow label="نام نمایشی" value={user.displayName} />
                <LedgerRow label="نام کاربری" value={user.username} dir="ltr" />
                {user.telegramUsername && (
                  <LedgerRow label="شناسه تلگرام" value={`@${user.telegramUsername}`} dir="ltr" />
                )}
                <LedgerRow
                  label="بودجه فردی شما"
                  value={toman(budget)}
                  hint={
                    user.assignedBudgetToman != null
                      ? "بودجه اختصاصی تنظیم‌شده توسط برگزارکننده"
                      : "بودجه پیش‌فرض رویداد"
                  }
                />
              </dl>
            </section>

            <section className="surface p-5 space-y-3">
              <h2 id="att-heading" className="text-sm font-semibold text-ink-deep">
                حضور و مهمان همراه
              </h2>
              <AttendanceForm
                initialAttendance={participation.attendance}
                initialPlusOne={participation.plusOne}
                disabled={!canEdit}
              />
            </section>

            <section className="surface p-5 flex flex-wrap items-center justify-between gap-3">
              <Link href="/change-password" className="btn-secondary btn-sm">
                <KeyRound className="h-4 w-4 text-muted" aria-hidden="true" />
                <span>تغییر رمز عبور</span>
              </Link>

              <form action={logoutAction}>
                <button type="submit" className="btn-danger btn-sm">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>خروج از حساب</span>
                </button>
              </form>
            </section>
          </div>
        );
      }}
    </ParticipantFrame>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
