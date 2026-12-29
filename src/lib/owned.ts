import type { Op, State } from "./store";
import type { Item, Product, Transaction } from "./types";

/** Things bought on saved bills that are not in Products, except the ones the user left out on purpose. */
export function notInProducts(s: State): Item[] {
  const there = new Set(s.products.map((p) => p.itemId));
  const spending = new Map(s.transactions.filter((t) => t.type === "purchase" || t.type === "expense").map((t) => [t.id, t]));
  const repairs = new Set(s.repairs.map((r) => r.transactionId)); // a new screen is part of the phone, not one more thing
  return s.items.filter((i) => i.kind === "product" && !i.notOwned && !there.has(i.id) && spending.has(i.transactionId) && !repairs.has(i.transactionId));
}

/** The product a bill row turns into. */
export const productFrom = (i: Item, t: Transaction, id: string, more: Partial<Product> = {}): Product => ({
  id, name: i.description, brand: "", model: "", serial: "", categoryId: i.categoryId, purchaseDate: t.date, currency: t.currency, price: i.total, seller: t.merchant,
  transactionId: t.id, itemId: i.id, status: "owned", notes: "", createdAt: new Date().toISOString(), ...more,
});

export const addToProductsOps = (s: State, items: Item[], newId: () => string): Op[] => items.flatMap((i) => {
  const t = s.transactions.find((x) => x.id === i.transactionId);
  return t ? [{ table: "products" as const, put: productFrom(i, t, newId()) }] : [];
});
export const leaveOutOps = (items: Item[]): Op[] => items.map((i) => ({ table: "items", put: { ...i, notOwned: true } }));
