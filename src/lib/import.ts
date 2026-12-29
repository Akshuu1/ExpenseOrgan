import { classifyBill, classifyItem, UNSORTED } from "./categories";
import { findDate } from "./parse";
import { toPaise } from "./money";
import { today } from "./dates";
import type { Category, Transaction, TxType } from "./types";

export const TARGETS = { date: "Date", title: "Title", total: "Amount", merchant: "Merchant", category: "Category", payMethod: "Payment method", type: "Type", notes: "Notes", invoiceNo: "Invoice no" } as const;
export type Target = keyof typeof TARGETS;
export type Mapping = Partial<Record<Target, number>>;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const t = text.replace(/^\uFEFF/, "");
  const first = t.split("\n", 1)[0];
  const sep = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return trimRows(rows.map((r) => r.map((x) => x.trim())));
}
/** Blank rows between the others stay, so "Row 12" means row 12 in the person's own file. */
function trimRows(rows: string[][]): string[][] {
  const used = (r: string[]) => r.some(Boolean);
  return rows.slice(Math.max(0, rows.findIndex(used)), rows.findLastIndex(used) + 1);
}

export async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet: read } = await import("read-excel-file/browser");
    const rows = await read(file);
    return trimRows(rows.map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : c === null || c === undefined ? "" : String(c).trim()))));
  }
  return parseCsv(await file.text());
}

const HINTS: [Target, RegExp][] = [
  ["date", /date/i], ["total", /^(total|amount|debit|price|cost|value|spent)/i], ["merchant", /merchant|vendor|seller|shop|store|payee|provider/i], ["category", /category/i],
  ["payMethod", /method|mode|payment/i], ["type", /^type/i], ["invoiceNo", /invoice|bill no|receipt no/i], ["notes", /note|remark|comment/i], ["title", /title|description|item|particular|narration|name/i],
];
export function guessMapping(head: string[]): Mapping {
  const out: Mapping = {};
  for (const [t, re] of HINTS) {
    const i = head.findIndex((h, k) => re.test(h) && !Object.values(out).includes(k));
    if (i >= 0) out[t] = i;
  }
  return out;
}

export type ImportRow = { line: number; error: string; tx: Transaction | null };

export function buildRows(rows: string[][], map: Mapping, cats: Category[], currency: string, id: () => string, taught: (shop: string) => string | undefined = () => undefined): ImportRow[] {
  return rows.flatMap((r, i): ImportRow[] => {
    if (!r.some(Boolean)) return [];
    const get = (t: Target) => (map[t] === undefined ? "" : (r[map[t]] ?? ""));
    const line = i + 2;
    const date = findDate(get("date"));
    if (!date) return [{ line, tx: null, error: get("date") ? `"${get("date")}" is not a date we can read` : "No date" }];
    const amount = toPaise(get("total"));
    if (Number.isNaN(amount) || amount === 0) return [{ line, tx: null, error: get("total") ? `"${get("total")}" is not an amount` : "No amount" }];
    const typed = get("type").toLowerCase();
    const type = (["purchase", "expense", "refund", "credit"].includes(typed) ? typed : amount < 0 ? "refund" : "expense") as TxType;
    const merchant = get("merchant");
    const title = get("title") || merchant || "Imported expense";
    const named = get("category").toLowerCase();
    const cat = named ? cats.find((c) => c.name.toLowerCase() === named) ?? cats.find((c) => c.name.toLowerCase().startsWith(named)) : undefined;
    const guess = taught(merchant || title) || classifyBill(merchant, title).categoryId || classifyItem(title).categoryId;
    const total = Math.abs(amount);
    return [{
      line, error: "",
      tx: { ...blankTransaction(currency), id: id(), type, title, date, merchant, total, amountPaid: total, invoiceNo: get("invoiceNo"), notes: get("notes"), payMethod: get("payMethod"), categoryId: cat?.id ?? guess ?? UNSORTED },
    }];
  });
}

export function blankTransaction(currency: string): Transaction {
  return {
    id: "", type: "expense", title: "", date: today(), merchant: "", gstin: "", invoiceNo: "", categoryId: "", currency, subtotal: 0, discount: 0, tax: 0, charges: 0, roundOff: 0, total: 0,
    amountPaid: 0, payStatus: "paid", payMethod: "", dueDate: "", period: "", notes: "", recurringId: "", refundOf: "", createdAt: new Date().toISOString(),
  };
}
