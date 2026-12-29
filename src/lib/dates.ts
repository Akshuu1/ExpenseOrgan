import type { Frequency } from "./types";

// Dates are plain "YYYY-MM-DD" strings in the user's own calendar, so a bill never
// shifts by a day because of a timezone. They also sort correctly as text.

const pad = (n: number) => String(n).padStart(2, "0");
const utc = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
};
const fromUtc = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function makeDate(y: number, m: number, d: number): string {
  if (y < 100) y += 2000;
  if (y > 2500 && y < 2643) y -= 543; // Thai calendar
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addDays(date: string, n: number): string {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

/** Jan 31 + 1 month = Feb 28, not Mar 3. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
}

export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 864e5);
export const startOfMonth = (d: string) => d.slice(0, 8) + "01";
export const endOfMonth = (d: string) => addDays(addMonths(startOfMonth(d), 1), -1);
/** Monday of that week. */
export const startOfWeek = (d: string) => addDays(d, -((utc(d).getUTCDay() + 6) % 7));

/** The latest three times this day ("05-31") has come round, newest first. 29 February skips to leap years. */
export function lastTimes(dayMonth: string, now = today()): string[] {
  const [m, d] = dayMonth.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => makeDate(+now.slice(0, 4) - i, m, d)).filter((x) => x && x <= now).slice(0, 3);
}

export function pretty(date: string, now = today()): string {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${date.slice(0, 4) === now.slice(0, 4) ? "" : ` ${y}`}`;
}

export function relative(date: string, now = today()): string {
  const n = daysBetween(now, date);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  const a = Math.abs(n);
  const words = a < 60 ? `${a} days` : a < 730 ? `${Math.round(a / 30.4)} months` : `${Math.round(a / 365)} years`;
  return n > 0 ? `in ${words}` : `${words} ago`;
}

const STEP_MONTHS: Partial<Record<Frequency, number>> = { monthly: 1, quarterly: 3, halfyearly: 6, yearly: 12 };

/**
 * The first due date after `after`. Always counted from the start date, so rent due
 * on the 31st goes 31 Jan, 28 Feb, 31 Mar instead of getting stuck on the 28th.
 */
export function nextOccurrence(start: string, freq: Frequency, customDays: number, after: string): string {
  const months = STEP_MONTHS[freq];
  const days = freq === "weekly" ? 7 : Math.max(1, Math.round(customDays) || 1);
  if (start > after) return start;
  if (!months) return addDays(start, (Math.floor(daysBetween(start, after) / days) + 1) * days);
  for (let k = 1; ; k++) {
    const d = addMonths(start, k * months);
    if (d > after) return d;
  }
}
