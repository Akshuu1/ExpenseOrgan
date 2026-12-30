import { addDays, daysBetween, today } from "./dates";
import { owed } from "./reports";
import type { State } from "./store";
import type { Claim, Warranty } from "./types";

export type WarrantyStatus = "active" | "expiring" | "expired" | "claim";

export function warrantyStatus(w: Warranty, claims: Claim[], now = today()): WarrantyStatus {
  if (claims.some((c) => c.warrantyId === w.id && c.status === "pending")) return "claim";
  if (w.end < now) return "expired";
  return daysBetween(now, w.end) <= Math.max(0, ...w.remindDays) ? "expiring" : "active";
}

export type Reminder = {
  id: string;
  kind: "recurring" | "bill" | "warranty" | "maintenance";
  title: string;
  detail: string;
  date: string;
  amount: number;
  currency?: string;
  href: string;
  leads: number[]; // remind this many days before
};

/** Every dated thing the user asked to be told about, soonest first. */
export function allReminders(s: State, now = today()): Reminder[] {
  const name = (id: string) => s.products.find((p) => p.id === id)?.name ?? "Product";
  const owned = new Set(s.products.filter((p) => p.status === "owned").map((p) => p.id));
  return [
    ...s.recurring.filter((r) => r.active).map((r): Reminder => ({ id: `r-${r.id}`, kind: "recurring", title: r.title, detail: "Expected", date: r.nextDue, amount: r.amount, currency: r.currency, href: "/recurring", leads: [r.remindDays] })),
    ...s.transactions.filter((t) => t.dueDate && owed(t) > 0).map((t): Reminder => ({ id: `b-${t.id}`, kind: "bill", title: t.title, detail: "Unpaid bill", date: t.dueDate, amount: owed(t), currency: t.currency, href: `/transactions/view?id=${t.id}`, leads: [3] })),
    ...s.warranties.filter((w) => w.end >= now && owned.has(w.productId)).map((w): Reminder => ({ id: `w-${w.id}`, kind: "warranty", title: name(w.productId), detail: "Warranty ends", date: w.end, amount: 0, href: `/products/view?id=${w.productId}`, leads: w.remindDays })),
    ...s.maintenance.filter((m) => m.nextDue && owned.has(m.productId)).map((m): Reminder => ({ id: `m-${m.id}`, kind: "maintenance", title: `${m.title}, ${name(m.productId)}`, detail: "Service due", date: m.nextDue, amount: 0, href: `/products/view?id=${m.productId}`, leads: [m.remindDays] })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Only what has entered its reminder window, or is overdue. */
export const dueNow = (s: State, now = today()) => allReminders(s, now).filter((r) => daysBetween(now, r.date) <= Math.max(0, ...r.leads));

const esc = (t: string) => t.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** Calendar files allow 75 bytes a line. Longer ones go on in the next line, after a space. */
function fold(line: string): string {
  let out = "", used = 0;
  for (const c of line) {
    const bytes = new TextEncoder().encode(c).length;
    if (used + bytes > 74) [out, used] = [`${out}\r\n `, 1];
    out += c;
    used += bytes;
  }
  return out;
}

/** A calendar file, so the phone's own calendar gives the alert even when the app is closed. */
export function toCalendar(rs: Reminder[]): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const events = rs.flatMap((r) => [
    "BEGIN:VEVENT",
    `UID:${r.id}@ownly`, // stable, so importing again updates instead of duplicating
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${r.date.replaceAll("-", "")}`,
    `DTEND;VALUE=DATE:${addDays(r.date, 1).replaceAll("-", "")}`,
    `SUMMARY:${esc(`${r.detail}: ${r.title}`)}`,
    // 9 am on the day, N days ahead. All-day events start at midnight.
    ...[...new Set(r.leads)].flatMap((d) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(r.title)}`, d === 0 ? "TRIGGER:PT9H" : `TRIGGER:-P${d - 1}DT15H`, "END:VALARM"]),
    "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KeepKaro//EN", ...events, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
