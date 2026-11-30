import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { BrandMark, PageSkeleton, ToneNotice } from "@/components/ui";
import { SetupForm } from "./setup-form";

async function SetupContent() {
  await connection();
  const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  const hasSecret = Boolean(process.env.SETUP_SECRET);

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="space-y-3">
          <BrandMark />
          <div>
            <h1 id="setup-heading" className="text-xl font-bold text-ink-deep">
              راه‌اندازی اولیه مدیر سامانه
            </h1>
            <p className="mt-1 text-sm text-muted">
              این صفحه فقط یک بار برای ایجاد نخستین حساب مدیر فعال است.
            </p>
          </div>
        </div>

        {adminCount > 0 ? (
          <ToneNotice tone="info" title="مدیر سامانه قبلاً تنظیم شده است">
            <p>
              امکان ساخت مجدد مدیر از این صفحه وجود ندارد.{" "}
              <Link href="/login" className="font-semibold text-brand underline">
                ورود به سامانه
              </Link>
            </p>
          </ToneNotice>
        ) : !hasSecret ? (
          <ToneNotice tone="warning" title="کلید SETUP_SECRET تنظیم نشده است">
            متغیر محیطی <code>SETUP_SECRET</code> را روی سرور تنظیم کنید و سپس این صفحه را تازه کنید.
          </ToneNotice>
        ) : (
          <div className="surface p-6">
            <SetupForm />
          </div>
        )}
      </div>
    </div>
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SetupContent />
    </Suspense>
  );
}
