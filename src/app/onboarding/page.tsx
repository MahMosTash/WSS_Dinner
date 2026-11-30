import { Suspense } from "react";
import Link from "next/link";
import { requireParticipantPage } from "@/server/session-guards";
import { getParticipation } from "@/server/services/participation";
import { effectiveBudget, getSettings } from "@/server/gate";
import { participantMutationsAllowed } from "@/lib/domain/deadline";
import { BrandMark, PageSkeleton, ToneNotice } from "@/components/ui";
import { OnboardingForm } from "./onboarding-form";

async function OnboardingContent() {
  const user = await requireParticipantPage({ allowUnboarded: true });
  const [settings, participation] = await Promise.all([getSettings(), getParticipation(user.id)]);
  const canEdit = participantMutationsAllowed({
    now: new Date(),
    deadline: settings.orderingDeadlineAt,
    orderingOpen: settings.orderingOpen,
    isAdmin: user.role === "ADMIN",
  });
  const budget =
    user.assignedBudgetToman != null || settings.defaultBudgetToman != null
      ? effectiveBudget(user, settings.defaultBudgetToman)
      : null;

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="space-y-3">
          <BrandMark />
          <div>
            <h1 id="onboard-heading" className="text-xl font-bold text-ink-deep">
              سلام {user.displayName}
            </h1>
            <p className="mt-1 text-sm text-muted">
              پاسخ به این سه سؤال کوتاه کافی است تا وضعیت شما برای {settings.title} مشخص شود.
            </p>
          </div>
        </div>

        {!canEdit && (
          <ToneNotice tone="warning" title="ثبت سفارش فعلاً بسته است">
            {settings.orderingOpen
              ? "مهلت ثبت اطلاعات به پایان رسیده است."
              : "برگزارکننده هنوز ثبت سفارش را باز نکرده است. می‌توانید فعلاً به داشبورد بروید."}{" "}
            <Link href="/" className="font-semibold underline">
              رفتن به خانه
            </Link>
          </ToneNotice>
        )}

        <div className="surface p-6">
          <OnboardingForm
            defaultAttendance={participation.attendance}
            defaultPlusOne={participation.plusOne}
            budgetToman={budget}
            canEdit={canEdit}
          />
        </div>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OnboardingContent />
    </Suspense>
  );
}
