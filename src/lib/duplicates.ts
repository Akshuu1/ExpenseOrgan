import type { State } from "./store";
import type { Transaction } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\d]/gu, "");

export type Possible = { transaction: Transaction; reason: string };

/** Records this one might repeat. Only ever a warning; the user decides. */
export function findDuplicates(s: State, t: Pick<Transaction, "id" | "merchant" | "date" | "total" | "invoiceNo" | "type">, hash = "", docId = ""): Possible[] {
  const sameFile = new Set(hash ? s.docs.filter((d) => d.hash === hash && d.id !== docId).flatMap((d) => s.links.filter((l) => l.docId === d.id && l.entity === "transaction").map((l) => l.entityId)) : []);
  return s.transactions.flatMap((o) => {
    if (o.id === t.id) return [];
    if (sameFile.has(o.id)) return [{ transaction: o, reason: "the same file" }];
    const a = norm(t.merchant), b = norm(o.merchant);
    const merchant = !!a && !!b && (a.includes(b) || b.includes(a));
    if (t.invoiceNo && norm(t.invoiceNo) === norm(o.invoiceNo) && (merchant || o.total === t.total)) return [{ transaction: o, reason: "the same invoice number" }];
    if (t.total > 0 && o.total === t.total && o.date === t.date && o.type === t.type && (merchant || !a || !b)) return [{ transaction: o, reason: "the same date and amount" }];
    return [];
  });
}
