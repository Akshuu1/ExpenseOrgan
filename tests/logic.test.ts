import { describe, expect, it } from "vitest";
import { addMonths, nextOccurrence } from "@/lib/dates";
import { allocate, money, toPaise } from "@/lib/money";
import { byCategory, costOfOwning, inRange, presetRange, spent, trend } from "@/lib/reports";
import { parseQuery, runQuery } from "@/lib/search";
import { dueNow, toCalendar, allReminders, warrantyStatus } from "@/lib/reminders";
import { duplicateIds, findDuplicates, findOriginal, findRepaired } from "@/lib/duplicates";
import { buildRows, guessMapping, parseCsv } from "@/lib/import";
import { rowOps } from "@/lib/backup";
import { safeCell, toCsv } from "@/lib/export";
import { sampleData } from "@/lib/sample";
import { allCategories, deleteProductOps, deleteTransactionOps, TABLES, type State } from "@/lib/store";
import { CATEGORIES, classifyItem } from "@/lib/categories";

const NOW = "2026-12-28";
const s = Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as State;
for (const op of sampleData(NOW)) if ("put" in op && op.table !== "files") (s[op.table] as unknown[]).push(op.put);
const search = (q: string) => runQuery(s, parseQuery(q, NOW));

describe("money", () => {
  it("parses Indian formats and rejects junk", () => {
    expect([toPaise("₹1,23,456.50"), toPaise("Rs. 99"), toPaise("0.29")]).toEqual([12345650, 9900, 29]);
    expect(toPaise("12abc")).toBeNaN();
    expect(["1.234,56", "€ 12.345.678,90", "-1.234,5", "29,96", "1,234.56"].map(toPaise)).toEqual([123456, 1234567890, -123450, 2996, 123456]);
    expect(money(12345650)).toBe("₹1,23,456.50");
  });
  it("splits without losing a paisa", () => {
    const parts = allocate(10000, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b)).toBe(10000);
    expect(allocate(-10001, [3, 7]).reduce((a, b) => a + b)).toBe(-10001);
  });
});

describe("dates", () => {
  it("keeps the 31st through short months", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(nextOccurrence("2027-01-31", "monthly", 0, "2027-02-28")).toBe("2027-03-31");
    expect(nextOccurrence("2026-12-01", "weekly", 0, "2026-12-08")).toBe("2026-12-15");
    expect(nextOccurrence("2026-12-01", "custom", 45, "2026-12-01")).toBe("2027-01-15");
  });
  it("uses the Indian financial year", () => {
    expect(presetRange("fy", "2027-02-10")).toEqual({ from: "2026-04-01", to: "2027-03-31" });
  });
});

describe("reports", () => {
  it("subtracts refunds, and category parts equal the total", () => {
    const { rows } = inRange(s.transactions, presetRange("all"), "INR");
    const parts = byCategory(rows, s.items, allCategories(s));
    expect(parts.reduce((a, c) => a + c.amount, 0)).toBe(spent(rows));
    expect(trend(rows, presetRange("all"), "month").reduce((a, p) => a + p.amount, 0)).toBe(spent(rows));
  });
  it("never mixes currencies", () => {
    const usd = { ...s.transactions[0], currency: "USD" };
    expect(inRange([usd], presetRange("all"), "INR")).toEqual({ rows: [], otherCurrency: 1 });
  });
  it("counts a linked repair once", () => {
    expect(costOfOwning(s, "demo-p2")).toEqual({ price: 4350000, care: 280000, total: 4630000 });
  });
});

describe("search understands the PRD's examples", () => {
  it.each([
    ["My last Zara purchase", 1], ["All laptop invoices", 0], ["AC repair receipts", 1],
  ])("%s", (q, n) => expect(search(q)).toHaveLength(n));
  it("Electricity bills from October", () => {
    const r = search("Electricity bills from October");
    expect(r.map((t) => [t.title, t.date])).toEqual([["Electricity bill", "2026-10-05"]]);
  });
  it("Grocery spending this month", () => expect(search("Grocery spending this month").map((t) => t.merchant)).toEqual(["Fresh Basket Supermarket"]));
  it("All purchases above ₹5,000", () => {
    const r = search("All purchases above ₹5,000.");
    expect(r.length).toBe(2);
    expect(r.every((t) => t.type === "purchase" && t.total >= 500000)).toBe(true);
  });
  it("finds invoice numbers that contain a year, and exact amounts", () => {
    const t = { ...s.transactions[0], id: "inv", invoiceNo: "SE/2026/0471", total: 4269200 };
    const s2 = { ...s, transactions: [...s.transactions, t] };
    expect(runQuery(s2, parseQuery("SE/2026/0471", NOW)).map((x) => x.id)).toEqual(["inv"]);
    expect(runQuery(s2, parseQuery("42692", NOW)).map((x) => x.id)).toEqual(["inv"]);
  });
  it("AC does not match accessories", () => expect(search("ac").every((t) => !/Refrig|Winter/.test(t.title))).toBe(true));
});

describe("reminders", () => {
  it("shows what is close and hides what is not", () => {
    const due = dueNow(s, NOW);
    expect(due.map((r) => r.id)).toEqual(expect.arrayContaining(["demo-t".length ? due.find((r) => r.kind === "bill")!.id : "", "w-demo-w1", "m-demo-m1"]));
    expect(due.some((r) => r.id === "w-demo-w2")).toBe(false);
  });
  it("tracks warranty status", () => {
    const [w1, w2, w3] = s.warranties;
    expect([w1, w2, w3].map((w) => warrantyStatus(w, [], NOW))).toEqual(["expiring", "active", "expired"]);
  });
  it("writes a calendar with alarms", () => {
    const ics = toCalendar(allReminders(s, NOW));
    expect(ics).toContain("TRIGGER:-P29DT15H");
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBe(ics.match(/END:VEVENT/g)!.length);
  });
});

it("warns about duplicates by invoice number, or by date and amount", () => {
  const z = s.transactions.find((t) => t.merchant === "Zara" && t.type === "purchase")!;
  expect(findDuplicates(s, { ...z, id: "new", date: "2026-01-01" })[0].reason).toMatch(/invoice number/);
  expect(findDuplicates(s, { ...z, id: "new", invoiceNo: "" })[0].reason).toMatch(/date and amount/);
  expect(findDuplicates(s, z)).toEqual([]);
});

describe("import and export", () => {
  const rows = parseCsv('Date,Description,Amount,Shop\r\n05/12/2026,"Tea, snacks","1,250.50",Cafe One\r\nsoon,x,5,y\r\n06/12/2026,Refund,-200,Zara\r\n');
  it("maps columns, keeps commas, reports bad rows", () => {
    const map = guessMapping(rows[0]);
    expect(map).toEqual({ date: 0, total: 2, merchant: 3, title: 1 });
    const out = buildRows(rows.slice(1), map, CATEGORIES, "INR", () => "x");
    expect(out[0].tx).toMatchObject({ title: "Tea, snacks", total: 125050, date: "2026-12-05", categoryId: "food-dining/cafes" });
    expect(out[1]).toMatchObject({ line: 3, tx: null });
    expect(out[2].tx).toMatchObject({ type: "refund", total: 20000 });
  });
  it("defuses spreadsheet formulas", async () => {
    expect(safeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(await toCsv(s, [{ ...s.transactions[0], title: "+cmd" }]).text()).toContain(",'+cmd,");
  });
});

describe("deleting", () => {
  it("removes a bill's rows but keeps the product", () => {
    const p = s.products[0];
    const ops = deleteTransactionOps(s, p.transactionId);
    expect(ops.filter((o) => o.table === "items")).toHaveLength(4);
    expect(ops).toContainEqual({ table: "products", put: { ...p, transactionId: "", itemId: "" } });
  });
  it("removes a product's history but keeps the money spent", () => {
    const ops = deleteProductOps(s, "demo-p2");
    expect(ops.map((o) => o.table).sort()).toEqual(["maintenance", "products", "repairs", "warranties"]);
  });
});

it("short category words match whole words only", () => {
  expect(classifyItem("Vitamin capsule").categoryId).toBe("health-personal-care/pharmacy");
  expect(classifyItem("Baseball cap").categoryId).toBe("shopping-fashion/accessories");
  expect(CATEGORIES.some((c) => c.id === classifyItem("LG Microwave").categoryId)).toBe(true);
});

describe("linking a new bill to what is already there", () => {
  const bill = s.transactions.find((t) => t.invoiceNo)!;
  it("finds the refunded bill by its number, and does not call the refund a duplicate", () => {
    expect(findOriginal(s, bill.invoiceNo, bill.merchant)).toBe(bill.id);
    expect(findOriginal(s, bill.invoiceNo, "Some Other Shop")).toBe("");
    expect(findOriginal(s, "", bill.merchant)).toBe("");
    expect(findDuplicates(s, { ...bill, id: "new", type: "refund" })).toEqual([]);
  });
  it("suggests a product for a repair only when exactly one fits", () => {
    const product = (id: string, name: string, more = {}) => ({ ...s.products[0], id, name, brand: "", model: "", serial: "", status: "owned" as const, ...more });
    const own = (...products: State["products"]) => ({ ...s, products });
    const text = "CoolCare Services\nProduct: Samsung Double Door Fridge\nGas refilling";
    expect(findRepaired(own(product("a", "Samsung Refrigerator"), product("b", "Samsung TV")), text)).toBe("a");
    expect(findRepaired(own(product("a", "Samsung Refrigerator 1"), product("b", "Samsung Refrigerator 2")), text)).toBe("");
    expect(findRepaired(own(product("a", "Samsung Refrigerator 1"), product("b", "Samsung Refrigerator 2", { serial: "RT28X99120" })), `${text}\nS/N RT28X99120`)).toBe("b");
    expect(findRepaired(own(product("a", "Samsung Refrigerator", { status: "sold" })), text)).toBe("");
  });
});

describe("duplicates over time", () => {
  const old = { ...s.transactions[0], id: "old", type: "purchase" as const, merchant: "Vijay Sales", invoiceNo: "INV-001", date: "2025-05-10", total: 129900 };
  const db = { ...s, transactions: [old] };
  it("allows an invoice number to come round again in a new financial year", () => {
    expect(findDuplicates(db, { ...old, id: "n", date: "2026-06-12", total: 249900 })).toEqual([]);
    expect(findDuplicates(db, { ...old, id: "n", date: "2025-06-12", total: 249900 })).toHaveLength(1);
  });
  it("matches a bank statement row to a saved purchase", () => {
    const row = { ...old, id: "n", type: "expense" as const, merchant: "VIJAY SALES BLR", invoiceNo: "" };
    expect([...duplicateIds(db, [row, { ...row, id: "m", total: 5 }])]).toEqual(["n"]);
    const late = (id: string, date: string) => ({ ...row, id, date });
    expect([...duplicateIds(db, [late("a", "2025-05-11"), late("b", "2025-05-12"), late("c", "2025-05-20")])]).toEqual(["a"]); // one purchase explains one row
  });
});

it("counts blank rows, so an import error names the row in the person's own file", () => {
  const rows = parseCsv("Date,Amount\n05/12/2026,10\n\n,\nsoon,5\n\n");
  expect(buildRows(rows.slice(1), guessMapping(rows[0]), CATEGORIES, "INR", () => "x").map((r) => [r.line, !!r.error])).toEqual([[2, false], [5, true]]);
});

it("folds long calendar lines without breaking a letter", () => {
  const cal = toCalendar([{ id: "a", kind: "bill", title: "बिजली का बिल ".repeat(12).trim(), detail: "Unpaid bill", date: "2027-01-05", amount: 1, href: "", leads: [3] }]);
  expect(cal.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  expect(cal.replace(/\r\n /g, "")).toContain("बिजली का बिल ".repeat(12).trim());
});

describe("restoring a backup", () => {
  const tables = () => structuredClone(Object.fromEntries(TABLES.map((t) => [t, s[t]]))) as unknown as Record<string, Record<string, unknown>[]>;
  const ops = (t: ReturnType<typeof tables>) => rowOps(t as never);
  it("takes everything the app saves", () => expect(ops(tables()).length).toBe(TABLES.reduce((n, t) => n + s[t].length, 0)));
  it("refuses rows that would break the screens", () => {
    for (const bad of [{ date: "2026-13-45" }, { total: "12" }, { type: "gift" }, { currency: "rupees" }, { id: 7 }, { title: undefined }]) {
      const t = tables();
      Object.assign(t.transactions[0], bad);
      expect(() => ops(t)).toThrow("damaged");
    }
  });
  it("keeps the bill when only its reading is damaged", () => {
    const doc = { id: "d", name: "a.pdf", mime: "application/pdf", size: 1, hash: "", uploadedAt: "", status: "saved", extraction: { items: "x" } };
    expect(ops({ docs: [doc] })).toEqual([{ table: "docs", put: { ...doc, extraction: null } }]);
  });
});
