import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-canvas px-4">
      <div className="surface max-w-md w-full p-6 text-center space-y-3">
        <p className="text-xs font-mono text-faint">404</p>
        <h1 className="text-lg font-bold text-ink-deep">صفحه مورد نظر پیدا نشد</h1>
        <p className="text-sm text-muted">
          ممکن است نشانی تغییر کرده باشد یا اجازه مشاهده این صفحه را نداشته باشید.
        </p>
        <div className="pt-2">
          <Link href="/" className="btn-primary btn-sm">
            بازگشت به خانه
          </Link>
        </div>
      </div>
    </div>
  );
}
