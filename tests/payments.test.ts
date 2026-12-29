import { describe, expect, it } from "vitest";
import { duplicateIds, findDuplicates } from "@/lib/duplicates";
import { blankTransaction } from "@/lib/import";
import { parseBill } from "@/lib/parse";
import { byPart, paymentsOf, withPayments } from "@/lib/payments";
import { byMethod, owed } from "@/lib/reports";
import { TABLES, type State } from "@/lib/store";

const bill = { ...blankTransaction("INR"), id: "b", type: "purchase" as const, title: "Gold ring", merchant: "Tanishq", date: "2026-12-20", total: 100000_00 };
const three = [{ amount: 30000_00, method: "UPI", date: "2026-12-20" }, { amount: 40000_00, method: "Card", date: "2026-12-22" }, { amount: 30000_00, method: "Cash", date: "2026-12-20" }];

describe("split payments", () => {
  it("works out paid, status and method from the list", () => {
    expect(withPayments(bill, three)).toMatchObject({ amountPaid: 100000_00, payStatus: "paid", payMethod: "UPI + Cash + Card" });
    const part = withPayments(bill, three.slice(0, 1));
    expect([part.payStatus, owed(part)]).toEqual(["partial", 70000_00]);
    expect(withPayments(bill, []).payStatus).toBe("unpaid");
  });
  it("shares a bill between methods without gaining or losing a rupee", () => {
    const part = withPayments(bill, three.slice(0, 2));
    expect(byMethod([part]).map((m) => [m.name, m.amount]).sort()).toEqual([["Card", 40000_00], ["Not paid yet", 30000_00], ["UPI", 30000_00]]);
    const over = withPayments({ ...bill, total: 50000_00 }, three); // a corrected bill that came out cheaper
    expect(byPart(over).reduce((a, p) => a + p.amount, 0)).toBe(50000_00);
    expect(owed(over)).toBe(0);
  });
  it("keeps older records as they were, and never invents a date", () => {
    expect(paymentsOf({ ...bill, amountPaid: bill.total, payMethod: "Card" })).toEqual([{ amount: bill.total, method: "Card", date: "2026-12-20" }]);
    expect(paymentsOf({ ...bill, amountPaid: 500, payStatus: "partial" })[0].date).toBe("");
  });
  it("matches statement rows to the parts, each part once", () => {
    const db = { ...Object.fromEntries(TABLES.map((t) => [t, []])), transactions: [withPayments(bill, three)] } as unknown as State;
    const row = (id: string, date: string, total: number) => ({ ...bill, id, date, total, merchant: "TANISHQ BLR" });
    expect([...duplicateIds(db, [row("upi", "2026-12-20", 30000_00), row("card", "2026-12-24", 40000_00), row("other", "2026-12-24", 40000_00), row("no", "2026-12-20", 999)])].sort()).toEqual(["card", "upi"]);
    expect(findDuplicates(db, row("n", "2026-12-22", 40000_00))[0].reason).toMatch(/payment/);
  });
  it("reads a split printed on the bill only when it adds up", () => {
    const text = (rest: string) => `Tanishq\nInvoice No: TJ/5\nDate: 20/12/2026\nDescription  Qty  Rate  Amount\nGold Ring  1  1000.00  1000.00\nTotal  1000.00\n${rest}`;
    expect(parseBill(text("Paid by UPI  300.00\nPaid by Credit Card  400.00\nCash  300.00")).payments).toEqual([{ method: "UPI", amount: 30000, date: "2026-12-20" }, { method: "Card", amount: 40000, date: "2026-12-20" }, { method: "Cash", amount: 30000, date: "2026-12-20" }]);
    expect(parseBill(text("Paid by UPI  300.00\nCash  1000.00\nChange  300.00")).payments?.map((p) => p.amount)).toEqual([30000, 70000]);
    expect(parseBill(text("Paid by UPI  300.00\nCash  500.00")).payments).toBeUndefined();
    expect(parseBill(text("Cash  1000.00")).payments).toBeUndefined();
  });
});
