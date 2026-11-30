"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpLeft,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Settings,
  Users,
  UsersRound,
  UtensilsCrossed,
} from "lucide-react";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/ui";
import { faNum } from "@/lib/format";

const ADMIN_NAV = [
  { href: "/admin", label: "نمای کلی", icon: LayoutDashboard },
  { href: "/admin/payments", label: "بررسی پرداخت‌ها", icon: CreditCard, badgeKey: "payments" as const },
  { href: "/admin/orders", label: "سفارش‌ها", icon: ClipboardList },
  { href: "/admin/participants", label: "شرکت‌کنندگان", icon: Users },
  { href: "/admin/groups", label: "گروه‌ها", icon: UsersRound },
  { href: "/admin/menu", label: "رستوران و منو", icon: UtensilsCrossed },
  { href: "/admin/reports", label: "گزارش و خروجی", icon: FileSpreadsheet },
  { href: "/admin/settings", label: "تنظیمات رویداد", icon: Settings },
  { href: "/admin/audit", label: "گزارش وقایع", icon: History },
];

export function AdminShell({
  adminName,
  pendingPaymentsCount,
  children,
}: {
  adminName: string;
  pendingPaymentsCount: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-l border-border bg-surface">
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link href="/admin">
            <BrandMark />
          </Link>
        </div>

        <nav aria-label="منوی مدیریت" className="flex-1 px-3 py-4 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between rounded-[6px] px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-brand-soft font-semibold text-brand"
                    : "text-muted hover:bg-surface-subtle hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badgeKey === "payments" && pendingPaymentsCount > 0 && (
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {faNum(pendingPaymentsCount)}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2 text-xs">
          <p className="px-2 text-muted truncate">مدیر: {adminName}</p>
          <Link
            href="/"
            className="flex items-center justify-between rounded-[6px] px-2.5 py-2 text-ink hover:bg-surface-subtle"
          >
            <span>نمای شرکت‌کننده</span>
            <ArrowUpLeft className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
          </Link>
        </div>
      </aside>

      {/* Mobile top bar + scrollable tabs */}
      <div className="lg:hidden sticky top-0 z-30 border-b border-border bg-surface">
        <div className="flex h-13 items-center justify-between px-4">
          <Link href="/admin">
            <BrandMark />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-[6px] border border-border px-2.5 py-1 text-xs font-medium text-ink"
          >
            <span>نمای کاربری</span>
            <ArrowUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <nav aria-label="منوی مدیریت موبایل" className="flex gap-1 overflow-x-auto px-3 pb-2">
          {ADMIN_NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 rounded-[6px] px-3 py-1.5 text-xs font-medium ${
                  active ? "bg-brand text-white" : "bg-surface-subtle text-muted"
                }`}
              >
                {item.label}
                {item.badgeKey === "payments" && pendingPaymentsCount > 0
                  ? ` (${faNum(pendingPaymentsCount)})`
                  : ""}
              </Link>
            );
          })}
        </nav>
      </div>

      <main className="flex-1 min-w-0 px-4 py-6 lg:px-8 lg:py-7">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
