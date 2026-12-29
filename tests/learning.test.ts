import { describe, expect, it } from "vitest";
import { classifyItem } from "@/lib/categories";
import { nearest } from "@/lib/classifier";
import { parseBill } from "@/lib/parse";
import { chances, examOf, learn, pickOf } from "@/lib/ranker";
import { filedByHand, lessonsOf, modelWith, totalModel } from "@/lib/training";
import type { Item, Transaction, Doc } from "@/lib/types";

describe("the model that picks one of several", () => {
  const rows = [{ choices: [["total", "big"], ["cash", "big"]], right: 0 }, { choices: [["cash"], ["total"]], right: 1 }, { choices: [["change"], ["total", "big"], ["cash", "big"]], right: 1 }];
  it("learns which clue counts", () => {
    const w = learn(rows, {});
    expect(examOf(rows, {})).toBeLessThan(3);
    expect(examOf(rows, w)).toBe(3);
    expect(w.total).toBeGreaterThan(w.cash);
    expect(pickOf([["cash", "big"], ["total"]], w)).toBe(1);
    expect(chances(rows[2].choices, w).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it("learns the same on every device", () => expect(learn(rows, {})).toEqual(learn(rows, {})));
  it("stays near its start when told to hold on", () => {
    const far = learn(rows, { total: -1 }), held = learn(rows, { total: -1 }, { hold: 5 });
    expect(Math.abs(held.total + 1)).toBeLessThan(Math.abs(far.total + 1));
  });
});

// A shop that calls its total "To settle", which no rule knows, and prints a larger "Total" for the points it gives.
const slip = (n: number, a: number, b: number) => `Corner Shop\nReceipt No: C-${100 + n}\nDate: 0${1 + (n % 9)}/03/2026\nTea    ${a}.00\nBread    ${b}.00\nTo settle    ${a + b}.00\nTotal    ${(a + b) * 7}.00\nThank you`;
const bills = [[30, 45], [22, 61], [80, 15], [41, 37], [55, 28], [19, 73], [64, 33], [47, 52]];
const db = (count: number, learning = true) => ({
  items: [] as Item[], settings: [{ id: "me" as const, name: "", currency: "INR", onboarded: true, learning }],
  transactions: bills.slice(0, count).map(([a, b], i) => ({ id: `t${i}`, total: (a + b) * 100 }) as Transaction),
  docs: bills.slice(0, count).map(([a, b], i) => ({ id: `d${i}`, extraction: parseBill(slip(i, a, b)) }) as Doc),
  links: bills.slice(0, count).map((_, i) => ({ id: `l${i}`, docId: `d${i}`, entity: "transaction" as const, entityId: `t${i}` })),
});

describe("learning from saved bills", () => {
  const unseen = slip(20, 34, 91);
  it("gets the total of a shop right after its bills were corrected", () => {
    expect(parseBill(unseen, "ocr", "", modelWith()).total).not.toBe(12500);
    const x = lessonsOf(db(8));
    expect(x).toMatchObject({ bills: 8, corrected: 8, before: 0, after: 8, used: true });
    expect(x.exam.after).toBeGreaterThanOrEqual(x.exam.before - 1);
    expect(x.newClues.join(" ")).toContain("settle");
    expect(parseBill(unseen, "ocr", "", totalModel(db(8))).total).toBe(12500);
  });
  it("forgets when the bills are deleted, and learns nothing when switched off", () => {
    expect(lessonsOf(db(0))).toMatchObject({ bills: 0, used: false, newClues: [] });
    expect(parseBill(unseen, "ocr", "", totalModel(db(8, false))).total).not.toBe(12500);
  });
  it("leaves an ordinary bill alone", () => {
    const plain = "Verma General Store\nBill No 146\nBucket    2    180.00    360.00\nMop    1    250.00    250.00\nTotal    610.00\nCash    1000.00\nChange    390.00";
    for (const m of [modelWith(), totalModel(db(8))]) expect(parseBill(plain, "ocr", "", m).total).toBe(61000);
  });
});

describe("learning categories", () => {
  const item = (description: string, categoryId: string, chosenAt?: number) => ({ id: description, description, categoryId, chosenAt }) as Item;
  it("files similar names the way the user did", () => {
    const lessons = filedByHand({ settings: [], items: [item("Zorbix Fluxer 200", "health-personal-care/medical", 5), item("Tomato", "other/gifts")] });
    expect(lessons).toEqual([{ name: "Zorbix Fluxer 200", categoryId: "health-personal-care/medical" }]);
    expect(nearest("Zorbix Fluxer XL", lessons)).toMatchObject({ categoryId: "health-personal-care/medical", taught: true });
    expect(classifyItem("Zorbix Fluxer XL", "", lessons).categoryId).toBe("health-personal-care/medical");
    expect(classifyItem("Basmati rice 5kg", "", lessons)).toEqual(classifyItem("Basmati rice 5kg"));
  });
});

it("never turns a weight into a non-number, even when a clue is new and the answer already certain", () => {
  const w = learn([{ choices: [["sure"], ["new", "no"]], right: 0 }], { sure: 20, no: -20 }, { rounds: 5 });
  expect(Object.values(w).every(Number.isFinite)).toBe(true);
});

it("leaves an amount alone that the rules can prove, unless the model is nearly certain", () => {
  const he = "קפה המרכז\nתאריך: 20/02/2024\nסלט ירוק    42.00\nקפה הפוך    22.00\nסה\"כ לתשלום    64.00 ₪\nמזומן    100.00\nעודף    36.00";
  expect(parseBill(he, "ocr", "he", modelWith()).total).toBe(6400);
});
it("calls a total a guess when only an unsure model speaks for it", () => {
  const text = "Ph bò tái    70.000\nBún ch    115.000\nTng cng    185.000 đ\nTiên mt    200.000";
  expect(parseBill(text, "ocr", "", () => ({ total: 20000000, sure: false })).certainty.total).toBe("guess");
  expect(parseBill(text, "ocr", "", () => ({ total: 18500000, sure: true })).certainty.total).toBe("labelled");
});
