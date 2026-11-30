import { Suspense } from "react";
import Link from "next/link";
import { requireParticipantPage } from "@/server/session-guards";
import { BrandMark, PageSkeleton } from "@/components/ui";
import { ChangePasswordForm } from "./change-password-form";

async function ChangePasswordContent() {
  const user = await requireParticipantPage({ allowPasswordChange: true, allowUnboarded: true });

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas px-4 py-12">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <div className="space-y-3">
          <BrandMark />
          <div>
            <h1 id="cp-heading" className="text-xl font-bold text-ink-deep">
              {user.mustChangePassword ? "تغییر رمز موقت" : "تغییر رمز عبور"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {user.mustChangePassword
                ? `${user.displayName} عزیز، برای ادامه ابتدا یک رمز شخصی انتخاب کنید.`
                : "پس از تغییر رمز، نشست‌های دیگر شما بسته می‌شوند."}
            </p>
          </div>
        </div>

        <div className="surface p-6">
          <ChangePasswordForm forced={user.mustChangePassword} />
        </div>

        {!user.mustChangePassword && (
          <Link href="/profile" className="block text-center text-sm text-muted hover:text-ink">
            بازگشت به پروفایل
          </Link>
        )}
      </div>
    </div>
  );
}

export default function ChangePasswordPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ChangePasswordContent />
    </Suspense>
  );
}
