import { describe, expect, it } from "vitest";
import { blankTransaction } from "@/lib/import";
import { addToProductsOps, leaveOutOps, notInProducts } from "@/lib/owned";
import { deleteBillAndMadeOps, deleteProductOps, TABLES, type Op, type State } from "@/lib/store";
import type { Item } from "@/lib/types";

const item = (id: string, kind: Item["kind"], transactionId = "b"): Item => ({ id, transactionId, line: 1, description: id, kind, categoryId: "shopping-fashion/clothing", qty: 1, unit: "", unitPrice: 100, discount: 0, tax: 0, total: 100 });
const base = {
  ...Object.fromEntries(TABLES.map((t) => [t, []])),
  transactions: [{ ...blankTransaction("INR"), id: "b", type: "purchase", date: "2026-12-01", merchant: "Zara", total: 300 }, { ...blankTransaction("INR"), id: "r", type: "refund", total: 100 }],
  items: [item("shirt", "product"), item("milk", "consumable"), item("back", "product", "r")],
} as unknown as State;
const apply = (s: State, ops: Op[]): State => ops.reduce((a, o) => o.table === "files" ? a : { ...a, [o.table]: [...(a[o.table] as { id: string }[]).filter((x) => x.id !== ("put" in o ? o.put.id : o.del)), ...("put" in o ? [o.put] : [])] }, s);

describe("products on saved bills", () => {
  it("offers bought products only, never groceries or things sent back", () => {
    expect(notInProducts(base).map((i) => i.id)).toEqual(["shirt"]);
  });
  it("adds them once, with their bill", () => {
    const s = apply(base, addToProductsOps(base, notInProducts(base), () => "p1"));
    expect(s.products[0]).toMatchObject({ name: "shirt", seller: "Zara", price: 100, transactionId: "b", itemId: "shirt" });
    expect(notInProducts(s)).toEqual([]);
    const gone = apply(s, deleteProductOps(s, "p1"));
    expect([gone.products.length, notInProducts(gone).length, gone.items.length]).toEqual([0, 0, 3]); // deleted means deleted
    expect(apply(s, deleteBillAndMadeOps(s, "b")).items.map((i) => i.id)).toEqual(["back"]);
  });
  it("remembers what was left out", () => {
    expect(notInProducts(apply(base, leaveOutOps(notInProducts(base))))).toEqual([]);
  });
});
