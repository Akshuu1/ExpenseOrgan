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

/** Records this one might repeat. Only ever a warning; the user decides. */
export function findDuplicates(s: State, t: Pick<Transaction, "id" | "merchant" | "date" | "total" | "invoiceNo" | "type">, hash = "", docId = ""): Possible[] {
  const sameFile = new Set(hash ? s.docs.filter((d) => d.hash === hash && d.id !== docId).flatMap((d) => s.links.filter((l) => l.docId === d.id && l.entity === "transaction").map((l) => l.entityId)) : []);
  return s.transactions.flatMap((o) => {
    if (o.id === t.id) return [];
    if (sameFile.has(o.id)) return [{ transaction: o, reason: "the same file" }];
    if (isMoneyIn(t.type) !== isMoneyIn(o.type)) return []; // a refund repeats its bill's number on purpose
    const a = norm(t.merchant), b = norm(o.merchant);
    const merchant = !!a && !!b && (a.includes(b) || b.includes(a));
    if (t.invoiceNo && norm(t.invoiceNo) === norm(o.invoiceNo) && (merchant || o.total === t.total)) return [{ transaction: o, reason: "the same invoice number" }];
    if (t.total > 0 && o.total === t.total && o.date === t.date && o.type === t.type && (merchant || !a || !b)) return [{ transaction: o, reason: "the same date and amount" }];
    return [];
  });
}
