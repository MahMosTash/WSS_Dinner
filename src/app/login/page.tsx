import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BrandMark, PageSkeleton } from "@/components/ui";
import { LoginForm } from "./login-form";

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const sp = await searchParams;
  const nextPath = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const user = await getCurrentUser();
  if (user) {
    if (user.mustChangePassword) redirect("/change-password");
    if (nextPath && nextPath !== "/login") redirect(nextPath);
    if (user.role === "ADMIN") redirect("/admin");
    redirect("/");
  }
  const [settings, adminCount] = await Promise.all([
    prisma.eventSettings.findUnique({ where: { id: "default" } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
  ]);

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas px-4 py-12">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <div className="space-y-3">
          <BrandMark />
          <div>
            <h1 id="login-heading" className="text-xl font-bold text-ink-deep">
              {settings?.title ?? "شام عوامل WSS"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              با نام کاربری و رمز موقتی که از طرف برگزارکننده دریافت کرده‌اید وارد شوید.
            </p>
          </div>
        </div>

        <div className="surface p-6">
          <LoginForm nextPath={nextPath} />
        </div>

        <p className="text-xs text-faint leading-relaxed">
          ثبت‌نام عمومی وجود ندارد. اگر نام کاربری ندارید یا دسترسی‌تان غیرفعال شده، با مسئول هماهنگی شام تماس بگیرید.
        </p>

        {adminCount === 0 && (
          <div className="rounded-[6px] border border-brand-border bg-brand-soft px-4 py-3 text-xs text-ink">
            <p className="font-medium">راه‌اندازی اولیه سامانه</p>
            <p className="mt-0.5 text-muted">
              هنوز حساب مدیر ساخته نشده است.{" "}
              <Link href="/setup" className="font-semibold text-brand underline underline-offset-2">
                ایجاد حساب مدیر
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
