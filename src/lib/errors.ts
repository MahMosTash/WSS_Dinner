export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  unauthorized: () => new AppError("وارد حساب نشده‌اید.", "UNAUTHORIZED", 401),
  forbidden: () => new AppError("اجازه این کار را ندارید.", "FORBIDDEN", 403),
  notFound: (what = "مورد") => new AppError(`${what} پیدا نشد.`, "NOT_FOUND", 404),
  conflict: (message: string) => new AppError(message, "CONFLICT", 409),
  locked: (message: string) => new AppError(message, "LOCKED", 423),
  invalid: (message: string) => new AppError(message, "INVALID", 400),
  rateLimited: () =>
    new AppError("تعداد تلاش‌ها زیاد بوده. کمی بعد دوباره وارد شوید.", "RATE_LIMITED", 429),
};
