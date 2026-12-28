import { classifyBill, classifyItem, UNSORTED } from "./categories";
import { makeDate, MONTHS } from "./dates";
import { money, toPaise } from "./money";
import type { Certainty, Extraction, ExtractedItem } from "./types";

// Turns the text of a bill into fields. Rules only, no AI. Two principles:
//  1. If a value was not found, say so. Never fill a gap with something plausible.
//  2. Check the arithmetic. A bill that adds up is the best proof we read it right.

const NUM = /-?(?:₹|rs\.?\s?|inr\s?)?-?\d[\d,]*(?:\.\d{1,2})?(?![\d%])/gi;
const amounts = (line: string) => (line.match(NUM) ?? []).map(toPaise).filter((n) => !Number.isNaN(n));
const lastAmount = (line: string) => amounts(line.replace(/\d+(\.\d+)?\s*%/g, " ")).at(-1);

const DATE_WORDS = MONTHS.join("|");
const DATE_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, (m) => makeDate(+m[1], +m[2], +m[3])],
  [/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/, (m) => makeDate(+m[3], +m[2], +m[1])], // day first, as in India
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s-]*(${DATE_WORDS})[a-z]*[\\s,'-]*(\\d{4}|\\d{2})\\b`, "i"), (m) => makeDate(+m[3], monthOf(m[2]), +m[1])],
  [new RegExp(`\\b(${DATE_WORDS})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "i"), (m) => makeDate(+m[3], monthOf(m[1]), +m[2])],
];
const monthOf = (s: string) => MONTHS.findIndex((m) => m.toLowerCase() === s.slice(0, 3).toLowerCase()) + 1;

export function findDate(line: string): string {
  for (const [re, make] of DATE_PATTERNS) {
    const m = line.match(re);
    if (m && make(m)) return make(m);
  }
  return "";
}

const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/;
const SUBTOTAL = /sub[\s-]*total|taxable (value|amount)|total before tax/i;
const TAX = /\b(c\s?gst|s\s?gst|i\s?gst|ut\s?gst|cess|vat|gst|total tax|tax amount)\b/i;
const DISCOUNT = /\b(discount|coupon|promo)\b/i;
const ROUND = /round(ed|ing)?[\s-]*off/i;
const STRONG_TOTAL = /grand\s*total|net\s*(payable|amount)|amount\s*(payable|due)|total\s*(amount|payable|due|fare|paid)|bill\s*amount|invoice\s*(total|value)|amount paid/i;
const TOTAL = /^\W*total\b/i;
const NOT_TOTAL = /total\s*(items?|qty|quantity|savings?|tax|discount|units|pcs)|you saved|in words/i;
const HEADER = /(description|particulars|item|product)/i;
const HEADER_NUM = /(qty|quantity|rate|price|amount|mrp|total)/i;
const FEE = /service charge|delivery|shipping|packing|convenience fee|platform fee|handling/i;
const META = /gstin|invoice|bill no|receipt no|phone|mobile|ph[.:]|tel[.:]|email|@|www\.|address|order (no|id)|customer|fssai|\bpan\b|cin[.:]|date|time|cashier|table no|state code|consumer|account no|ship to|bill to/i;
const FOOTER = /thank|visit again|terms|payment|paid by|upi|card|cash|change|authori[sz]ed|signature|e\.?\s?&\s?o|exchange|return/i;
const ADDRESS = /\b(road|rd|street|st|nagar|floor|sector|layout|cross|main|colony|marg|plot|shop no|complex|\d{6})\b/i;
const GENERIC = /^(tax\s*invoice|invoice|bill|cash\s*(memo|bill)|receipt|retail invoice|original.*|duplicate.*|estimate|welcome.*|bill of supply|.*for recipient.*)$/i;

function findMerchant(lines: string[]): { value: string; how: Certainty } {
  for (const l of lines) {
    const m = l.match(/(?:sold by|seller|merchant|billed by)\s*[:\-]\s*(.+)/i);
    if (m && /[a-z]{3}/i.test(m[1])) return { value: nameCase(tidy(m[1])), how: "labelled" };
  }
  for (const l of lines.slice(0, 6)) {
    const name = tidy(l.replace(/tax invoice|cash memo|bill of supply/gi, ""));
    if ((name.match(/[a-z]/gi) ?? []).length < 3 || GENERIC.test(name) || META.test(name) || ADDRESS.test(name) || findDate(name)) continue;
    return { value: nameCase(name), how: "guess" };
  }
  return { value: "", how: "missing" };
}

/** "FRESH BASKET SUPERMARKET" reads better as a name; short ones like BESCOM are left alone. */
const nameCase = (s: string) => (s === s.toUpperCase() && s.includes(" ") ? s.toLowerCase().replace(/(^|[\s.&(-])[a-z]/g, (c) => c.toUpperCase()) : s);
const tidy = (s: string) => s.replace(/\s{2,}.*/, "").replace(/^[^a-z0-9]+|[^a-z0-9.)&]+$/gi, "").trim();

function parseItem(raw: string, hasHsn: boolean): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const line = raw.replace(/^\s*\d{1,3}[.)]?\s+(?=[a-z])/i, "").replace(/[|]/g, " ").trim();
  // Everything after the last word is numbers: "Cotton shirt  6205  2  899.00  1,798.00"
  const m = line.match(/^(.*?[a-z)\]"'][^\s]*)\s+((?:[x×@*]\s*)?(?:₹|rs\.?\s?)?-?\d[\d,.\s%₹x×@*]*(?:(?:nos?|pcs?|kgs?|gms?|ltrs?|units?|pack)\.?\s*[\d,.\s%₹x×@*]*)?)$/i);
  if (!m) return null;
  let [, name, tail] = m;
  // "Atta 5kg  1  265  265": a size stuck to its unit belongs to the name, not the numbers.
  const size = tail.match(/^\d+(?:\.\d+)?(?:kgs?|gms?|ltrs?|pcs?)\b\s*/i);
  if (size && amounts(tail.slice(size[0].length)).length) {
    name += ` ${size[0].trim()}`;
    tail = tail.slice(size[0].length);
  }
  let nums = amounts(tail.replace(/\d+(\.\d+)?\s*%/g, " "));
  if (hasHsn && nums.length > 2 && nums[0] >= 100000 && nums[0] % 100 === 0 && nums[0] <= 9999999900) nums = nums.slice(1);
  if (!nums.length) return null;
  const total = nums.at(-1)!;
  if (total <= 0) return null;

  let qty = 1;
  let unitPrice = total;
  let check = false;
  if (nums.length > 1) {
    const close = (q: number, p: number) => Math.abs((q / 100) * p - total) <= Math.max(2, total * 0.001);
    let found = false;
    for (let i = 0; i < nums.length - 1 && !found; i++)
      for (let j = 0; j < nums.length - 1 && !found; j++) {
        if (i === j || nums[i] <= 0 || nums[i] > 1000_00) continue;
        if (close(nums[i], nums[j])) {
          [qty, unitPrice, found] = [nums[i] / 100, nums[j], true];
        }
      }
    // "2  900.00": a quantity and an amount, no unit price printed
    if (!found && nums.length === 2 && nums[0] <= 100_00 && nums[0] % 100 === 0 && nums[0] > 0) {
      [qty, unitPrice, found] = [nums[0] / 100, Math.round(total / (nums[0] / 100)), true];
    }
    check = !found;
  }
  const unit = tail.match(/\b(kg|gm|ltr|pack)/i)?.[1].toLowerCase() ?? "";
  return { description: tidy(name), qty, unit, unitPrice, total, serial: "", warrantyMonths: 0, check };
}

export function parseBill(text: string, engine: Extraction["engine"] = "ocr"): Extraction {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\t/g, "  ").trim()).filter(Boolean);
  const issues: string[] = [];
  const certainty: Extraction["certainty"] = {
    merchant: "missing", date: "missing", total: "missing", invoiceNo: "missing", tax: "missing", discount: "missing", dueDate: "missing",
  };

  const merchant = findMerchant(lines);
  certainty.merchant = merchant.how;
  const bill = classifyBill(merchant.value, text);

  let invoiceNo = "";
  let date = "";
  let dueDate = "";
  let period = "";
  for (const l of lines) {
    const inv = l.match(/(?:invoice|bill|receipt|order|inv)\s*(?:no|number|num|id|#)?\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i);
    if (!invoiceNo && inv && inv[1].length > 2 && !findDate(inv[1])) invoiceNo = inv[1];
    if (/due\s*(date|on|by)|pay\s*(by|before)|last date/i.test(l)) {
      const at = l.search(/due\s*(date|on|by)|pay\s*(by|before)|last date/i);
      dueDate ||= findDate(l.slice(at));
      if (!date && /date/i.test(l.slice(0, at))) date = findDate(l.slice(0, at));
      continue;
    }
    if (/billing\s*period|bill\s*period|\bperiod\b/i.test(l)) {
      period ||= l.replace(/.*?period\s*[:\-]?\s*/i, "").trim();
      continue;
    }
    if (!date && /date|dt[.:]|dated/i.test(l) && !/expiry|exp\.|mfg|delivery date/i.test(l)) date = findDate(l.slice(l.search(/date|dt[.:]/i))) || findDate(l);
  }
  if (date) certainty.date = "labelled";
  else {
    date = lines.map(findDate).find((d) => d && d !== dueDate) ?? "";
    if (date) certainty.date = "guess";
  }
  if (invoiceNo) certainty.invoiceNo = "labelled";
  if (dueDate) certainty.dueDate = "labelled";

  // --- money summary ---
  let subtotal = 0, discount = 0, tax = 0, roundOff = 0, total = 0, plain = 0;
  const gstLines: number[] = [];
  let totalTax = 0;
  const headerAt = lines.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && amounts(l).length < 2);
  const summaryAt = lines.findIndex((l, i) => i > headerAt && (SUBTOTAL.test(l) || STRONG_TOTAL.test(l) || (TOTAL.test(l) && !NOT_TOTAL.test(l)) || (TAX.test(l) && !/gstin/i.test(l) && amounts(l).length > 0 && headerAt >= 0)) && lastAmount(l) !== undefined);
  const summary = summaryAt < 0 ? [] : lines.slice(summaryAt);
  for (const l of summary) {
    const n = lastAmount(l);
    if (n === undefined || /gstin/i.test(l)) continue;
    if (SUBTOTAL.test(l)) subtotal ||= n;
    else if (ROUND.test(l)) roundOff = /\(\s*-|-\s*(₹|rs\.?)?\s*\d/i.test(l) ? -Math.abs(n) : n;
    else if (/total tax|tax amount/i.test(l)) totalTax ||= n;
    else if (NOT_TOTAL.test(l)) continue;
    else if (DISCOUNT.test(l)) discount += Math.abs(n);
    else if (STRONG_TOTAL.test(l)) total ||= n;
    else if (TOTAL.test(l)) plain = n; // the last plain "Total" is usually the final one
    else if (TAX.test(l)) gstLines.push(n);
  }
  tax = gstLines.reduce((a, b) => a + b, 0) || totalTax;
  if (tax) certainty.tax = "labelled";
  if (discount) certainty.discount = "labelled";
  if (total || plain) certainty.total = "labelled";
  total ||= plain;

  // --- line items ---
  const items: ExtractedItem[] = [];
  const isUtility = bill.docType === "Utility bill";
  if (!isUtility) {
    const hasHsn = headerAt >= 0 && /hsn|sac/i.test(lines[headerAt]);
    const end = summaryAt < 0 ? lines.length : summaryAt;
    for (const l of lines.slice(headerAt + 1, end)) {
      const serial = l.match(/(?:serial|s\/n|sr\.? ?no|imei)\s*(?:no|number)?\s*[.:#-]*\s*([A-Z0-9]{5,})/i);
      const last = items.at(-1);
      if (serial && last) {
        last.serial ||= serial[1];
        continue;
      }
      const w = l.match(/(\d+)\s*(year|yr|month)s?\b[^\d]*warranty|warranty\s*[:\-]?\s*(\d+)\s*(year|yr|month)/i);
      if (w && last) {
        last.warrantyMonths ||= Number(w[1] ?? w[3]) * (/month/i.test(w[2] ?? w[4]) ? 1 : 12);
        continue;
      }
      if (META.test(l) || GSTIN.test(l) || (headerAt < 0 && (FOOTER.test(l) || ADDRESS.test(l) || findDate(l)))) continue;
      const it = parseItem(l, hasHsn);
      if (it) items.push({ ...it, ...classifyItem(it.description, bill.categoryId) });
    }
    // Delivery, service charge and packing printed under the subtotal are still rows on the bill.
    for (const l of summary) {
      if (!FEE.test(l) || TAX.test(l) || SUBTOTAL.test(l)) continue;
      const n = lastAmount(l);
      if (!n || n <= 0) continue;
      const description = tidy(l.replace(NUM, " ").replace(/[@%:+]/g, " ").replace(/\d/g, "")) || "Charges";
      items.push({ description, ...classifyItem(description), qty: 1, unit: "", unitPrice: n, total: n, serial: "", warrantyMonths: 0, check: false });
    }
  }

  // --- does it add up? ---
  const itemSum = items.reduce((a, i) => a + i.total, 0);
  const near = (a: number, b: number) => Math.abs(a - b) <= 100; // within ₹1, for rounding
  const adds = (t: number) =>
    near(itemSum - discount + roundOff + tax, t) || // tax added on top
    near(itemSum - discount + roundOff, t) || // prices already include tax, as with MRP
    near(itemSum + roundOff, t); // rows already show the discounted price
  if (items.length && total && !adds(total)) {
    // OCR often reads the ₹ sign as a digit, turning ₹450 into 2450.
    const digits = String(total / 100);
    const stripped = toPaise(digits.slice(1));
    if (stripped > 0 && adds(stripped)) {
      issues.push(`The total looked like ${money(total)}, but the rows add up to ${money(stripped)}, so that is what we filled in.`);
      total = stripped;
      certainty.total = "guess";
    } else {
      issues.push(`The rows add up to ${money(itemSum)}, which does not match the total of ${money(total)}. A row may be missing or misread.`);
    }
  }
  if (!total && items.length) {
    total = itemSum - discount + tax + roundOff;
    certainty.total = "guess";
    issues.push("No printed total was found. This one is the sum of the rows.");
  }
  if (items.some((i) => i.check)) issues.push("On the marked rows, quantity × price does not equal the row total.");
  if (!merchant.value) issues.push("The shop or provider name was not clear.");
  if (!date) issues.push("No date was found.");
  if (!total) issues.push("No total was found. Please type it in.");

  let categoryId = bill.categoryId;
  if (items.length && (!categoryId || !categoryId.includes("/"))) {
    // No clue from the shop: use the category most of the money went to.
    const by = new Map<string, number>();
    for (const i of items) by.set(i.categoryId, (by.get(i.categoryId) ?? 0) + i.total);
    categoryId = [...by].sort((a, b) => b[1] - a[1])[0][0];
  }

  const pay = [["UPI", /\bupi\b|gpay|google pay|phonepe|paytm/i], ["Card", /\bcard\b|visa|mastercard|rupay/i], ["Cash", /\bcash\b(?!\s*(memo|bill))/i], ["Net banking", /net\s*banking|neft|imps/i]] as const;
  return {
    engine, text, merchant: merchant.value, gstin: text.match(GSTIN)?.[0] ?? "", invoiceNo, date, dueDate, period,
    subtotal, discount, tax, roundOff, total,
    docType: bill.docType, categoryId: categoryId || UNSORTED,
    payMethod: isUtility ? "" : pay.find(([, re]) => re.test(text))?.[0] ?? "",
    items, certainty, issues,
  };
}
