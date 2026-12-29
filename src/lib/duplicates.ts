import type { State } from "./store";
import type { Transaction } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\d]/gu, "");

export type Possible = { transaction: Transaction; reason: string };

export const isMoneyIn = (type: Transaction["type"]) => type === "refund" || type === "credit";

/** The bill a refund belongs to: same shop, and the invoice number printed on the refund. */
export function findOriginal(s: State, refundFor: string, merchant: string): string {
  if (!norm(refundFor)) return "";
  const m = norm(merchant);
  const hits = s.transactions.filter((o) => !isMoneyIn(o.type) && norm(o.invoiceNo) === norm(refundFor) && (!m || !o.merchant || norm(o.merchant).includes(m) || m.includes(norm(o.merchant))));
  return hits.length === 1 ? hits[0].id : "";
}

/** One name for things people and repair shops call differently. */
const plainName = (x: string) => x.toLowerCase().replace(/\bfridge\b/g, "refrigerator").replace(/\b(tv|led tv)\b/g, "television").replace(/\b(ac|a\/c)\b/g, "air conditioner").replace(/\bgeyser\b/g, "water heater").replace(/\b(mobile|smartphone)\b/g, "phone");
const wordsIn = (x: string) => new Set(plainName(x).match(/[\p{L}\p{M}\d]{3,}/gu) ?? []);
const VAGUE = new Set(["the", "and", "for", "with", "new", "pro", "door", "double", "single", "black", "white", "star", "inch", "ltr", "litre", "service", "services", "repair"]);

/** The one owned product a repair bill talks about, or "" when none or several fit. Only ever a suggestion. */
export function findRepaired(s: State, text: string): string {
  const words = wordsIn(text);
  const scored = s.products.filter((p) => p.status === "owned").map((p) => {
    if (p.serial.split(/,\s*/).some((c) => c.length >= 5 && text.toLowerCase().includes(c.toLowerCase()))) return { id: p.id, score: 99 };
    const own = [...wordsIn(`${p.brand} ${p.name} ${p.model}`)].filter((w) => !VAGUE.has(w) && !/^\d+$/.test(w));
    return { id: p.id, score: own.filter((w) => words.has(w)).length };
  }).sort((a, b) => b.score - a.score);
  // Two shared words ("Samsung", "refrigerator"), and no other product that fits as well.
  return scored[0]?.score >= 2 && scored[0].score > (scored[1]?.score ?? 0) ? scored[0].id : "";
}

/** India numbers bills afresh every April, so INV-001 comes round again. */
const financialYear = (d: string) => (d.slice(5) >= "04-01" ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1);

/** Refunds that arrived before their bill, waiting to be linked to it. */
export function waitingRefunds(s: State, bill: Pick<Transaction, "invoiceNo" | "merchant">): Transaction[] {
  if (!norm(bill.invoiceNo)) return [];
  const m = norm(bill.merchant);
  return s.transactions.filter((t) => isMoneyIn(t.type) && !t.refundOf && (!m || !t.merchant || norm(t.merchant) === m)
    && s.links.some((l) => l.entityId === t.id && norm(s.docs.find((d) => d.id === l.docId)?.extraction?.refundFor ?? "") === norm(bill.invoiceNo)));
}

/** Records this one might repeat. Only ever a warning; the user decides. */
export function findDuplicates(s: State, t: Pick<Transaction, "id" | "merchant" | "date" | "total" | "invoiceNo" | "type">, hash = "", docId = ""): Possible[] {
  const sameFile = new Set(hash ? s.docs.filter((d) => d.hash === hash && d.id !== docId).flatMap((d) => s.links.filter((l) => l.docId === d.id && l.entity === "transaction").map((l) => l.entityId)) : []);
  return s.transactions.flatMap((o) => {
    if (o.id === t.id) return [];
    if (sameFile.has(o.id)) return [{ transaction: o, reason: "the same file" }];
    if (isMoneyIn(t.type) !== isMoneyIn(o.type)) return []; // a refund repeats its bill's number on purpose
    const a = norm(t.merchant), b = norm(o.merchant);
    const merchant = !!a && !!b && (a.includes(b) || b.includes(a));
    if (t.invoiceNo && norm(t.invoiceNo) === norm(o.invoiceNo) && (merchant || o.total === t.total) && (o.total === t.total || !t.date || !o.date || financialYear(o.date) === financialYear(t.date))) return [{ transaction: o, reason: "the same invoice number" }];
    if (t.total > 0 && o.total === t.total && o.date === t.date && (merchant || !a || !b)) return [{ transaction: o, reason: "the same date and amount" }];
    if (t.total > 0 && merchant && o.payments?.some((p) => p.amount === t.total && p.date === t.date)) return [{ transaction: o, reason: "a payment of the same amount on that date" }];
    return [];
  });
}

const DAY = 86_400_000;
/**
 * The same check for a whole spreadsheet, looking only at records with the same amount or number.
 * A bank can post a card payment a few days late, so the same shop and amount up to 3 days earlier also
 * counts. Each saved record explains only one row, so buying the same thing daily is not a repeat.
 */
export function duplicateIds(s: State, txs: Transaction[]): Set<string> {
  const near = new Map<string, Transaction[]>();
  const parts = new Map<number, { key: string; date: string; t: Transaction }[]>();
  const add = (k: string, t: Transaction) => { const list = near.get(k); if (list) list.push(t); else near.set(k, [t]); };
  for (const t of s.transactions) {
    add(`${t.date}|${t.total}`, t);
    if (t.invoiceNo) add(`#${norm(t.invoiceNo)}`, t);
    // A bill paid in parts shows up on statements as its parts.
    const list = [{ amount: t.total, date: t.date }, ...(t.payments ?? [])];
    list.forEach((p, i) => {
      if (i && p.amount === t.total) return; // one payment for all of it is the bill itself
      const part = { key: `${t.id}|${i}`, date: p.date || t.date, t };
      const same = parts.get(p.amount);
      if (same) same.push(part);
      else parts.set(p.amount, [part]);
      if (t.payments && p.date !== t.date) add(`${p.date}|${p.amount}`, t);
      else if (t.payments && p.amount !== t.total) add(`${t.date}|${p.amount}`, t);
    });
  }
  const used = new Set<string>();
  const found = new Set(txs.filter((t) => {
    const transactions = [...(near.get(`${t.date}|${t.total}`) ?? []), ...(t.invoiceNo ? near.get(`#${norm(t.invoiceNo)}`) ?? [] : [])];
    const same = transactions.length ? findDuplicates({ ...s, transactions }, t) : [];
    same.forEach((d) => {
      const part = parts.get(t.total)?.find((p) => p.t.id === d.transaction.id && p.date === t.date && !used.has(p.key));
      if (part) used.add(part.key);
    });
    return same.length > 0;
  }).map((t) => t.id));
  for (const t of txs) {
    const shop = norm(t.merchant || t.title);
    if (found.has(t.id) || !t.date || t.invoiceNo || !shop) continue;
    const late = parts.get(t.total)?.find(({ key, date, t: o }) => {
      const days = (Date.parse(t.date) - Date.parse(date)) / DAY;
      const other = norm(o.merchant);
      return !used.has(key) && days > 0 && days <= 3 && other.length > 2 && (shop.includes(other) || other.includes(shop)) && isMoneyIn(o.type) === isMoneyIn(t.type);
    });
    if (!late) continue;
    used.add(late.key);
    found.add(t.id);
  }
  return found;
}
