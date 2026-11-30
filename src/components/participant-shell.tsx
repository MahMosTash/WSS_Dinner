"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Home,
  ReceiptText,
  Shield,
  User as UserIcon,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui";
import { faNum } from "@/lib/format";

const PRIMARY_NAV = [
  { href: "/", label: "خانه", icon: Home },
  { href: "/menu", label: "منو", icon: UtensilsCrossed },
  { href: "/groups", label: "گروه", icon: Users },
  { href: "/order", label: "سفارش", icon: ReceiptText },
];

export function ParticipantShell({
  user,
  unreadCount,
  children,
}: {
  user: { displayName: string; role: "ADMIN" | "PARTICIPANT" };
  unreadCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh flex flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/" className="focus-visible:rounded">
            <BrandMark />
          </Link>

          <nav aria-label="منوی اصلی" className="hidden md:flex items-center gap-1">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-3 py-1.5 rounded-[6px] text-sm font-medium transition-colors ${
                    active
                      ? "bg-brand-soft text-brand"
                      : "text-muted hover:text-ink hover:bg-surface-subtle"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            {user.role === "ADMIN" && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-brand-border bg-brand-soft px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-[#eaddec]"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span>پنل مدیریت</span>
              </Link>
            )}
            <Link
              href="/notifications"
              aria-label={unreadCount > 0 ? `${unreadCount} اعلان خوانده‌نشده` : "اعلان‌ها"}
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-[6px] transition-colors ${
                isActive("/notifications")
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -left-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white tabular-nums">
                  {faNum(unreadCount)}
                </span>
              )}
            </Link>
            <Link
              href="/profile"
              aria-label="حساب کاربری"
              className={`inline-flex h-9 items-center gap-1.5 rounded-[6px] px-2.5 text-sm transition-colors ${
                isActive("/profile")
                  ? "bg-brand-soft text-brand font-medium"
                  : "text-muted hover:bg-surface-subtle hover:text-ink"
              }`}
            >
              <UserIcon className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline max-w-[120px] truncate">{user.displayName}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 pt-5 pb-24 md:py-8">
        {children}
      </main>

      <nav
        aria-label="ناوبری موبایل"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-4">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? "text-brand" : "text-muted"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
