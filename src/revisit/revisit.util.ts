import { newReviewCode } from '../common/utils/review-code';

export function revisitPublicPath(code: string): string {
  return `/quick-revisit/${encodeURIComponent(code.trim())}`;
}

export function revisitPublicUrl(appUrl: string, code: string): string {
  const base = appUrl.replace(/\/$/, '');
  return `${base}${revisitPublicPath(code)}`;
}

export function newRewardCode(): string {
  return `QR-${newReviewCode(5)}`;
}

export function maskMobile(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `•••• ${digits.slice(-4)}`;
}

export function startOfCalendarDay(d: Date, tzOffsetMinutes = 330): Date {
  const local = new Date(d.getTime() + tzOffsetMinutes * 60_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const day = local.getUTCDate();
  return new Date(Date.UTC(y, m, day) - tzOffsetMinutes * 60_000);
}

function formatLocalTime(d: Date, tzOffsetMinutes = 330): string {
  const local = new Date(d.getTime() + tzOffsetMinutes * 60_000);
  const h24 = local.getUTCHours();
  const min = local.getUTCMinutes();
  const h12 = h24 % 12 || 12;
  const ampm = h24 < 12 ? 'am' : 'pm';
  return min ? `${h12}:${String(min).padStart(2, '0')} ${ampm}` : `${h12} ${ampm}`;
}

/** When the guest can count the next visit after `lastVisitAt`, or null if they can count now. */
export function nextVisitAllowedAt(
  lastVisitAt: Date | null,
  visitFrequency: string,
  visitFrequencyHours: number,
): Date | null {
  if (!lastVisitAt) return null;
  const now = Date.now();
  if (visitFrequency === 'unlimited') return null;
  if (visitFrequency === 'once_per_day') {
    const nextDay = startOfCalendarDay(lastVisitAt).getTime() + 86_400_000;
    return now >= nextDay ? null : new Date(nextDay);
  }
  const hours = Math.max(1, visitFrequencyHours || 24);
  const next = lastVisitAt.getTime() + hours * 3_600_000;
  return now >= next ? null : new Date(next);
}

export function nextVisitAtIso(
  lastVisitAt: Date | null,
  visitFrequency: string,
  visitFrequencyHours: number,
): string | null {
  const at = nextVisitAllowedAt(lastVisitAt, visitFrequency, visitFrequencyHours);
  return at ? at.toISOString() : null;
}

export function nextVisitLabel(
  lastVisitAt: Date | null,
  visitFrequency: string,
  visitFrequencyHours: number,
): string | null {
  const at = nextVisitAllowedAt(lastVisitAt, visitFrequency, visitFrequencyHours);
  return at ? formatLocalTime(at) : null;
}
