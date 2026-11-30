export function isPastDeadline(now: Date, deadline: Date | null | undefined): boolean {
  if (!deadline) return false;
  return now.getTime() >= deadline.getTime();
}

export function participantMutationsAllowed(input: {
  now: Date;
  deadline: Date | null | undefined;
  orderingOpen: boolean;
  isAdmin: boolean;
}): boolean {
  if (input.isAdmin) return true;
  if (!input.orderingOpen) return false;
  return !isPastDeadline(input.now, input.deadline);
}

export function remainingMs(now: Date, deadline: Date | null | undefined): number | null {
  if (!deadline) return null;
  return deadline.getTime() - now.getTime();
}

function faDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
}

export function formatRemaining(ms: number | null): string {
  if (ms === null) return "مهلت هنوز تعیین نشده";
  if (ms <= 0) return "مهلت گذشته است";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${faDigits(days)} روز و ${faDigits(hours)} ساعت مانده`;
  if (hours > 0) return `${faDigits(hours)} ساعت و ${faDigits(minutes)} دقیقه مانده`;
  return `${faDigits(minutes)} دقیقه مانده`;
}
