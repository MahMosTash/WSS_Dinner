import type { Metadata, Viewport } from "next";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "شام عوامل WSS — سامانه هماهنگی",
  description: "سامانه ثبت سفارش، گروه‌بندی و مدیریت بودجه شام عوامل سلسله سمینارهای زمستانه شریف",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#864a82",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className="h-full">
      <body className="min-h-full bg-canvas text-ink antialiased">{children}</body>
    </html>
  );
}
