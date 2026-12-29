import { describe, expect, it } from "vitest";
import { UNSORTED } from "@/lib/categories";
import { nameKey, taughtBill, taughtItem } from "@/lib/learned";
import type { Item, Transaction } from "@/lib/types";

const item = (description: string, categoryId: string, chosenAt?: number) => ({ id: description + chosenAt, description, categoryId, chosenAt }) as Item;
const bill = (merchant: string, categoryId: string, chosenAt?: number) => ({ id: merchant + chosenAt, merchant, title: merchant, categoryId, chosenAt }) as Transaction;
const db = (items: Item[], transactions: Transaction[] = []) => ({ items, transactions, categories: [] });
const HOME = "home-furniture/home-improvement", BOOKS = "education/books", PAPER = "education/stationery";

describe("remembering categories picked by hand", () => {
  it("ignores size, amount and capitals", () => {
    expect(nameKey("FEVICOL  500 g")).toBe(nameKey("Fevicol 1kg"));
    expect(nameKey("सरसों तेल 1 लीटर")).toBe("सरसों तेल");
    expect(taughtItem(db([item("Fevicol 1kg", HOME, 1)]), "FEVICOL 500 g")?.categoryId).toBe(HOME);
  });

  it("learns only from picks, never from our own guesses", () => {
    expect(taughtItem(db([item("Fevicol 1kg", BOOKS)]), "Fevicol 1kg")).toBeUndefined();
    expect(taughtBill(db([], [bill("Sharma Stores", BOOKS)]), "Sharma Stores")).toBeUndefined();
  });

  it("lets the latest pick win", () => {
    expect(taughtItem(db([item("Fevicol", PAPER, 9), item("Fevicol", HOME, 5)]), "Fevicol")?.categoryId).toBe(PAPER);
  });

  it("sees through a small misreading but not a different thing", () => {
    const x = db([item("RD Sharma Mathematics", BOOKS, 1), item("Amul Butter", PAPER, 2), item("Item 3 (name not clear)", BOOKS, 3)]);
    expect(taughtItem(x, "RD Sharma Mathematic")?.categoryId).toBe(BOOKS);
    expect(taughtItem(db([item("Cotton Skirt", PAPER, 1)]), "Cotton Shirt")).toBeUndefined();
    for (const n of ["Amul Milk", "Butter Naan", "Sharma Sweets", "Item 3 (name not clear)", "Item 4 (name not clear)", "", "12"]) expect(taughtItem(x, n), n).toBeUndefined();
  });

  it("files a shop's next bill the same way, unless the shop was filed two ways", () => {
    expect(taughtBill(db([], [bill("Sharma Stores", BOOKS, 1)]), "SHARMA STORES")?.categoryId).toBe(BOOKS);
    const shop = [bill("BigBazaar", BOOKS, 1), bill("BigBazaar", PAPER, 2)];
    expect(taughtBill(db([], shop), "BigBazaar")).toBeUndefined();
    expect(taughtBill(db([], [...shop, bill("BigBazaar", PAPER, 3)]), "BigBazaar")?.categoryId).toBe(PAPER);
  });

  it("forgets a category that was deleted or is Miscellaneous", () => {
    expect(taughtItem(db([item("Fevicol", "my-gone", 1)]), "Fevicol")).toBeUndefined();
    expect(taughtItem(db([item("Fevicol", UNSORTED, 1)]), "Fevicol")).toBeUndefined();
  });
});
