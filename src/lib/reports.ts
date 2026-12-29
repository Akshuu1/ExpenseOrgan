import { byPart } from "./payments";
import { groupOf } from "./categories";
import { addDays, addMonths, endOfMonth, MONTHS, pretty, startOfMonth, startOfWeek, today } from "./dates";
import { allocate } from "./money";
import type { Category, Item, Transaction } from "./types";
import { currencyOf, type State } from "./store";

export type Range = { from: string; to: string };

export const PRESETS = {
  month: "This month",
  last: "Last month",
  quarter: "Last 3 months",
  year: "This year",
  fy: "Financial year",
  all: "All time",
  custom: "Custom",
} as const;
export type Preset = keyof typeof PRESETS;

export function presetRange(p: Preset, now = today()): Range {
  const month = startOfMonth(now);
  const y = Number(now.slice(0, 4));
  switch (p) {
    case "last": return { from: addMonths(month, -1), to: addDays(month, -1) };
    case "quarter": return { from: addMonths(month, -2), to: endOfMonth(now) };
    case "year": return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "fy": { // India: 1 April to 31 March
      const s = now.slice(5) >= "04-01" ? y : y - 1;
      return { from: `${s}-04-01`, to: `${s + 1}-03-31` };
    }
    case "all": return { from: "0000-01-01", to: "9999-12-31" };
    default: return { from: month, to: endOfMonth(now) };
  }
}

/** Refunds and credits reduce spending. */
export const signed = (t: Transaction) => (t.type === "refund" || t.type === "credit" ? -t.total : t.total);

/** What a report covers: the date range, in one currency. Never adds rupees to dollars. */
export function inRange(txs: Transaction[], r: Range, currency: string) {
  const dated = txs.filter((t) => t.date >= r.from && t.date <= r.to);
  return { rows: dated.filter((t) => t.currency === currency), otherCurrency: dated.filter((t) => t.currency !== currency).length };
}

export const spent = (rows: Transaction[]) => rows.reduce((a, t) => a + signed(t), 0);
export const owed = (t: Transaction) => (t.type === "refund" || t.type === "credit" ? 0 : Math.max(0, t.total - t.amountPaid));

export type Slice = { id: string; name: string; amount: number; count: number };

function tally(entries: { id: string; name: string; amount: number }[]): Slice[] {
  const map = new Map<string, Slice>();
  for (const e of entries) {
    const s = map.get(e.id) ?? { id: e.id, name: e.name, amount: 0, count: 0 };
    s.amount += e.amount;
    s.count++;
    map.set(e.id, s);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

/**
 * Spending by category group. A supermarket bill holding vegetables AND a T-shirt is split
 * by its rows, with tax and discount shared out in proportion, so the parts equal the total.
 */
export function byCategory(rows: Transaction[], items: Item[], cats: Category[]): Slice[] {
  const byTx = Map.groupBy ? Map.groupBy(items, (i) => i.transactionId) : group(items);
  return tally(
    rows.flatMap((t) => {
      const its = (byTx.get(t.id) ?? []).filter((i) => i.total > 0);
      if (!its.length) {
        const g = groupOf(cats, t.categoryId);
        return [{ id: g.id, name: g.name, amount: signed(t) }];
      }
      const shares = new Map<string, { name: string; weight: number }>();
      for (const i of its) {
        const g = groupOf(cats, i.categoryId);
        shares.set(g.id, { name: g.name, weight: (shares.get(g.id)?.weight ?? 0) + i.total });
      }
      const list = [...shares];
      const parts = allocate(signed(t), list.map(([, s]) => s.weight));
      return list.map(([id, s], k) => ({ id, name: s.name, amount: parts[k] }));
    }),
  );
}
function group(items: Item[]) {
  const m = new Map<string, Item[]>();
  for (const i of items) m.set(i.transactionId, [...(m.get(i.transactionId) ?? []), i]);
  return m;
}

export const byMerchant = (rows: Transaction[]) => tally(rows.map((t) => ({ id: t.merchant.toLowerCase() || "-", name: t.merchant || "No merchant", amount: signed(t) })));
export const byMethod = (rows: Transaction[]) => tally(rows.flatMap((t) => (signed(t) < 0
  ? [{ id: t.payMethod || "-", name: t.payMethod || "Not recorded", amount: signed(t) }]
  : byPart(t).map((p) => ({ id: p.unpaid ? "unpaid" : p.method || "-", name: p.unpaid ? "Not paid yet" : p.method || "Not recorded", amount: p.amount })))));

export type Bucket = "day" | "week" | "month" | "year";
export type Point = { key: string; label: string; long: string; amount: number };

/** Totals over time, including empty days or months so gaps are visible. */
export function trend(rows: Transaction[], r: Range, bucket: Bucket): Point[] {
  if (!rows.length) return [];
  const dates = rows.map((t) => t.date).sort();
  const from = r.from < "1990" ? dates[0] : r.from;
  const to = r.to > "2200" ? dates.at(-1)! : r.to;
  const start = (d: string) => (bucket === "day" ? d : bucket === "week" ? startOfWeek(d) : bucket === "month" ? startOfMonth(d) : d.slice(0, 4) + "-01-01");
  const step = (d: string) => (bucket === "day" ? addDays(d, 1) : bucket === "week" ? addDays(d, 7) : addMonths(d, bucket === "month" ? 1 : 12));
  const sums = new Map<string, number>();
  for (const t of rows) sums.set(start(t.date), (sums.get(start(t.date)) ?? 0) + signed(t));
  const out: Point[] = [];
  for (let d = start(from); d <= to && out.length < 1000; d = step(d)) {
    const mon = MONTHS[Number(d.slice(5, 7)) - 1];
    const label = bucket === "day" ? String(Number(d.slice(8))) : bucket === "week" ? pretty(d, d) : bucket === "month" ? mon : d.slice(0, 4);
    const long = bucket === "day" ? pretty(d) : bucket === "week" ? `Week of ${pretty(d)}` : bucket === "month" ? `${mon} ${d.slice(0, 4)}` : d.slice(0, 4);
    out.push({ key: d, label, long, amount: sums.get(d) ?? 0 });
  }
  return out;
}

/** Everything a product has cost: its price, plus each linked repair and service bill once. */
export function costOfOwning(s: State, productId: string) {
  const p = s.products.find((x) => x.id === productId);
  const ids = new Set([
    ...s.repairs.filter((r) => r.productId === productId).map((r) => r.transactionId),
    ...s.maintenance.filter((m) => m.productId === productId).flatMap((m) => m.history.map((h) => h.transactionId)),
  ]);
  const care = s.transactions.filter((t) => ids.has(t.id) && (!p || t.currency === currencyOf(s, p))).reduce((a, t) => a + t.total, 0);
  return { price: p?.price ?? 0, care, total: (p?.price ?? 0) + care };
}

/** Bills linked to a repair or a service. */
export function careSpending(s: State, rows: Transaction[]) {
  const rep = new Set(s.repairs.map((r) => r.transactionId));
  const mnt = new Set(s.maintenance.flatMap((m) => m.history.map((h) => h.transactionId)));
  return { repairs: spent(rows.filter((t) => rep.has(t.id))), maintenance: spent(rows.filter((t) => mnt.has(t.id) && !rep.has(t.id))) };
}
