import { categoryName } from "./categories";
import { pretty } from "./dates";
import { byCategory, spent, type Range } from "./reports";
import { allCategories, settingsOf, type State } from "./store";
import type { Transaction } from "./types";
import { money } from "./money";
import { paymentsOf } from "./payments";

const HEAD = ["Date", "Type", "Title", "Merchant", "Category", "Currency", "Subtotal", "Discount", "Tax", "Charges", "Total", "Paid", "Status", "Method", "Invoice no", "Due date", "Notes", "Paid in parts"];

function table(s: State, rows: Transaction[]): (string | number)[][] {
  const cats = allCategories(s);
  const n = (p: number) => p / 100;
  return rows.map((t) => [t.date, t.type, t.title, t.merchant, categoryName(cats, t.categoryId), t.currency, n(t.subtotal), n(t.discount), n(t.tax), n(t.charges), n(t.total), n(t.amountPaid), t.payStatus, t.payMethod, t.invoiceNo, t.dueDate, t.notes, (t.payments ?? []).map((p) => `${p.amount / 100} ${p.method || "?"} ${p.date}`.trim()).join("; ")]);
}
function itemTable(s: State, rows: Transaction[]): (string | number)[][] {
  const cats = allCategories(s);
  return rows.flatMap((t) => s.items.filter((i) => i.transactionId === t.id).sort((a, b) => a.line - b.line).map((i) => [t.date, t.merchant, i.description, i.kind, categoryName(cats, i.categoryId), i.qty, i.unitPrice / 100, i.total / 100]));
}
/** One row per payment, so a card or bank statement can be checked against it. */
const payTable = (rows: Transaction[]) => rows.filter((t) => t.type !== "refund" && t.type !== "credit").flatMap((t) => paymentsOf(t).map((p) => [p.date, t.merchant, t.title, p.method, p.amount / 100, t.currency, t.date]));
const PAY_HEAD = ["Paid on", "Merchant", "Bill", "Method", "Amount", "Currency", "Bill date"];
const ITEM_HEAD = ["Date", "Merchant", "Item", "Type", "Category", "Qty", "Unit price", "Row total"];

/** Text starting with = + - @ would run as a formula in Excel, so it gets a leading quote. */
export const safeCell = (v: string | number) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const csvCell = (v: string | number) => {
  const t = String(safeCell(v));
  return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

export function toCsv(s: State, rows: Transaction[]): Blob {
  const text = [HEAD, ...table(s, rows)].map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }); // the BOM makes Excel show ₹ and Hindi correctly
}

export async function toXlsx(s: State, rows: Transaction[]): Promise<Blob> {
  const { default: write } = await import("write-excel-file/browser");
  const sheet = (name: string, head: string[], body: (string | number)[][]) => ({
    sheet: name,
    data: [head.map((value) => ({ value, fontWeight: "bold" as const })), ...body.map((r) => r.map((value) => (typeof value === "number" ? { value, type: Number } : { value: value || undefined, type: String })))],
    columns: head.map((h) => ({ width: Math.max(12, h.length + 4) })),
  });
  return write([sheet("Records", HEAD, table(s, rows)), sheet("Items", ITEM_HEAD, itemTable(s, rows)), sheet("Payments", PAY_HEAD, payTable(rows))]).toBlob();
}

export async function toPdf(s: State, rows: Transaction[], range: Range, title: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const { currency } = settingsOf(s);
  // The built-in PDF fonts have no ₹ glyph and only Latin letters.
  const amount = (p: number) => money(p, currency).replace("₹", "Rs ");
  const plain = (t: string) => t.replaceAll("₹", "Rs ").replace(/[^\x20-\xff]/g, "?");
  const doc = new jsPDF();
  doc.setFontSize(18).text(plain(title), 14, 18);
  const span = range.from < "1990" ? "All records" : `${pretty(range.from, "0")} to ${pretty(range.to, "0")}`;
  doc.setFontSize(10).text(`${span}   |   ${rows.length} records   |   Total ${amount(spent(rows))}`, 14, 26);
  const right = (cols: number[]) => ({ didParseCell: (d: { column: { index: number }; cell: { styles: { halign: string } } }) => { if (cols.includes(d.column.index)) d.cell.styles.halign = "right"; } });
  const style = { styles: { fontSize: 8.5 }, headStyles: { fillColor: [35, 54, 217] as [number, number, number] } };
  autoTable(doc, { ...style, startY: 32, head: [["Category", "Records", "Amount"]], body: byCategory(rows, s.items, allCategories(s)).map((c) => [plain(c.name), c.count, amount(c.amount)]), ...right([1, 2]) });
  autoTable(doc, { ...style, head: [["Date", "Title", "Merchant", "Type", "Status", "Amount"]], body: rows.map((t) => [t.date, plain(t.title), plain(t.merchant), t.type, t.payStatus, amount(t.type === "refund" || t.type === "credit" ? -t.total : t.total)]), ...right([5]) });
  return doc.output("blob");
}
