import { addDays, addMonths, startOfMonth, today } from "./dates";
import { blankTransaction } from "./import";
import type { Op } from "./store";
import type { ItemKind, Transaction } from "./types";

// Invented records so someone can look around before adding their own.
// Every id starts with "demo-", so they can all be removed in one tap.

export function sampleData(now = today()): Op[] {
  const ops: Op[] = [];
  let n = 0;
  const tx = (date: string, title: string, merchant: string, categoryId: string, rupees: number, extra: Partial<Transaction> = {}, items: [string, ItemKind, string, number, number][] = []) => {
    const id = `demo-t${++n}`;
    const total = Math.round(rupees * 100);
    ops.push({ table: "transactions", put: { ...blankTransaction("INR"), id, date, title, merchant, categoryId, total, amountPaid: total, payMethod: "UPI", createdAt: `${date}T10:00:00.000Z`, ...extra } });
    items.forEach(([description, kind, cat, qty, price], i) =>
      ops.push({ table: "items", put: { id: `${id}-i${i}`, transactionId: id, line: i + 1, description, kind, categoryId: cat, qty, unit: "", unitPrice: price * 100, discount: 0, tax: 0, total: qty * price * 100, notOwned: true } }));
    return id;
  };

  const groceries = [2140, 1865, 2390, 1720, 2055, 1990];
  const power = [1390, 1280, 1545, 1820, 2110, 1690];
  for (let k = 0; k < 6; k++) {
    const m = addMonths(startOfMonth(now), -k);
    const on = (day: number) => addDays(m, day - 1);
    const past = (day: number) => on(day) <= now;
    if (past(1)) tx(on(1), "House rent", "R. Venkatesh", "home-living/rent", 22000, { type: "expense", recurringId: "demo-r1", payMethod: "Net banking" });
    if (past(3)) tx(on(3), "Broadband", "ACT Fibernet", "bills-utilities/internet-broadband", 943, { recurringId: "demo-r2" });
    if (past(5)) tx(on(5), "Electricity bill", "BESCOM", "bills-utilities/electricity", power[k], { recurringId: "demo-r3", ...(k === 0 ? { payStatus: "unpaid", amountPaid: 0, payMethod: "", dueDate: addDays(now, 2) } : {}) });
    if (past(7)) tx(on(7), "Weekly groceries", "Fresh Basket Supermarket", "grocery-household/food-groceries", groceries[k], { type: "purchase" }, [
      ["Atta 5kg", "consumable", "grocery-household/food-groceries", 1, 265],
      ["Milk 1L", "consumable", "grocery-household/dairy", 6, 68],
      ["Vegetables", "consumable", "grocery-household/fruits-vegetables", 1, groceries[k] - 265 - 408 - 290],
      ["Dishwash gel", "consumable", "grocery-household/cleaning-products", 1, 290],
    ]);
    if (past(11)) tx(on(11), "Fuel", "Indian Oil", "transport-vehicles/fuel", 1500 + k * 60);
    if (past(13)) tx(on(13), "Dinner with friends", "Spice Garden", "food-dining/restaurants", 1640 - k * 110, { payMethod: "Card" });
    if (past(18)) tx(on(18), "Metro card top-up", "Namma Metro", "transport-vehicles/public-transport", 500);
    if (past(21)) tx(on(21), "Netflix", "Netflix", "entertainment-subscriptions/streaming", 199, { recurringId: "demo-r4", payMethod: "Card" });
  }
  const winter = addDays(now, -9);
  tx(winter, "Winter clothes", "Zara", "shopping-fashion/clothing", 6470, { type: "purchase", payMethod: "Card", invoiceNo: "ZR-88213" }, [
    ["Linen shirt", "product", "shopping-fashion/clothing", 2, 1590],
    ["Straight jeans", "product", "shopping-fashion/clothing", 1, 2590],
    ["Leather belt", "product", "shopping-fashion/accessories", 1, 700],
  ]);
  tx(addDays(now, -4), "Shirt returned", "Zara", "shopping-fashion/clothing", 1590, { type: "refund", payMethod: "Card" });

  const bought = addDays(addMonths(now, -12), 6);
  const inv = tx(bought, "Refrigerator and extension boards", "Sharma Electronics", "electronics-appliances/refrigerators", 28690, { type: "purchase", invoiceNo: "SE/0471", payMethod: "Card" }, [
    ["Samsung refrigerator 253L", "product", "electronics-appliances/refrigerators", 1, 26990],
    ["Extension board", "product", "electronics-appliances/device-accessories", 2, 450],
    ["Installation", "service", "home-living/installation", 1, 500],
    ["Delivery", "fee", "other/delivery-fees", 1, 300],
  ]);
  const acBought = addMonths(now, -20);
  const base = { status: "owned" as const, notes: "", createdAt: `${now}T00:00:00.000Z` };
  ops.push({ table: "products", put: { ...base, id: "demo-p1", name: "Refrigerator 253L", brand: "Samsung", model: "RT28", serial: "RT28X99120", categoryId: "electronics-appliances/refrigerators", purchaseDate: bought, price: 2699000, seller: "Sharma Electronics", transactionId: inv, itemId: `${inv}-i0` } });
  ops.push({ table: "products", put: { ...base, id: "demo-p2", name: "1.5 ton split AC", brand: "Daikin", model: "FTKF50", serial: "", categoryId: "electronics-appliances/air-conditioners", purchaseDate: acBought, price: 4350000, seller: "Croma", transactionId: "", itemId: "" } });
  ops.push({ table: "products", put: { ...base, id: "demo-p3", name: "MacBook Air 13", brand: "Apple", model: "M4", serial: "", categoryId: "electronics-appliances/laptops", purchaseDate: addMonths(now, -5), price: 9990000, seller: "Croma", transactionId: "", itemId: "" } });
  const w = { exclusions: "", verified: true, remindDays: [30, 7, 0] };
  ops.push({ table: "warranties", put: { ...w, id: "demo-w1", productId: "demo-p1", provider: "Samsung India", type: "manufacturer", start: bought, end: addDays(addMonths(bought, 12), -1), coverage: "Parts and labour" } });
  ops.push({ table: "warranties", put: { ...w, id: "demo-w2", productId: "demo-p1", provider: "Samsung India", type: "manufacturer", start: bought, end: addDays(addMonths(bought, 120), -1), coverage: "Compressor only" } });
  ops.push({ table: "warranties", put: { ...w, id: "demo-w3", productId: "demo-p2", provider: "Daikin", type: "manufacturer", start: acBought, end: addDays(addMonths(acBought, 12), -1), coverage: "Full unit" } });
  ops.push({ table: "warranties", put: { ...w, id: "demo-w4", productId: "demo-p3", provider: "Apple", type: "manufacturer", start: addMonths(now, -5), end: addDays(addMonths(now, 7), -1), coverage: "Hardware", verified: false } });
  const fix = addMonths(now, -2);
  const rep = tx(fix, "AC gas refill", "CoolCare Services", "home-living/repairs", 2800);
  ops.push({ table: "repairs", put: { id: "demo-x1", productId: "demo-p2", transactionId: rep, date: fix, provider: "CoolCare Services", problem: "Not cooling", work: "Gas refilled, leak sealed", parts: "Flare nut" } });
  ops.push({ table: "maintenance", put: { id: "demo-m1", productId: "demo-p2", title: "AC servicing", everyMonths: 6, nextDue: addDays(now, 5), remindDays: 7, history: [{ date: addDays(addMonths(now, -6), 5), note: "Filters cleaned", transactionId: "" }] } });

  const next = (day: number) => { const d = addDays(startOfMonth(now), day - 1); return d > now ? d : addMonths(d, 1); };
  const start = addMonths(startOfMonth(now), -5);
  const rec = { frequency: "monthly" as const, customDays: 30, active: true, remindDays: 3 };
  ops.push({ table: "recurring", put: { ...rec, id: "demo-r1", title: "House rent", merchant: "R. Venkatesh", categoryId: "home-living/rent", amount: 2200000, start, nextDue: next(1) } });
  ops.push({ table: "recurring", put: { ...rec, id: "demo-r2", title: "Broadband", merchant: "ACT Fibernet", categoryId: "bills-utilities/internet-broadband", amount: 94300, start: addDays(start, 2), nextDue: next(3) } });
  ops.push({ table: "recurring", put: { ...rec, id: "demo-r3", title: "Electricity bill", merchant: "BESCOM", categoryId: "bills-utilities/electricity", amount: 150000, start: addDays(start, 4), nextDue: next(5) } });
  ops.push({ table: "recurring", put: { ...rec, id: "demo-r4", title: "Netflix", merchant: "Netflix", categoryId: "entertainment-subscriptions/streaming", amount: 19900, start: addDays(start, 20), nextDue: next(21) } });
  return ops;
}
