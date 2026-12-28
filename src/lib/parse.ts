import { classifyBill, classifyItem, UNSORTED } from "./categories";
import { makeDate, MONTHS } from "./dates";
import { money, toPaise } from "./money";
import type { Certainty, Extraction, ExtractedItem } from "./types";

// Turns the text of a bill into fields. Rules only, no AI. Two principles:
//  1. If a value was not found, say so. Never fill a gap with something plausible.
//  2. Check the arithmetic. A bill that adds up is the best proof we read it right.

const NUM = /-?(?:₹|rs\.?\s?|inr\s?)?-?\d[\d,]*(?:\.\d{1,2})?(?![\d%])/gi;
/** A long run of plain digits is a barcode, card slip or phone number. No shop prints ₹1 crore as 10000000. */
const isCode = (s: string) => /^\D*(\d{8,}|0\d{2,})\D*$/.test(s);
const amounts = (line: string) => (line.match(NUM) ?? []).filter((s) => !isCode(s)).map(toPaise).filter((n) => !Number.isNaN(n));
/** Amounts printed with paise or cents, "450.00", the surest sign that a number is money. */
const DECIMAL = /\d\.\d{2}(?!\d)/;

/**
 * Much of Europe prints 1.234,50 where India prints 1,234.50. Indian grouping never leaves two
 * digits after the last comma, so "29,96" can only be a decimal. Rewrites those bills to our style.
 */
function plainDecimals(text: string): string {
  const comma = text.match(/(?<![\d,])\d{1,3}(?:\.\d{3})*, ?\d{2}(?![\d,.])|(?<![\d,.])\d+,\d{2}(?![\d,.])/g)?.length ?? 0;
  const point = text.match(/\d\. ?\d{2}(?![\d.])/g)?.length ?? 0;
  const last = (t: string) => t.replace(/(?<![\d,.])(\d{1,6}),(\d{2})(?=\s*[A-Z]{0,3}\s*$)/gm, "$1.$2"); // one misread point
  if (comma < 2 || comma <= point) return last(text);
  return text.replace(/(?<![\d,.])(\d{1,3}(?:\.\d{3})+|\d+), ?(\d{2})(?![\d,.])/g, (_, whole: string, cents: string) => `${whole.replaceAll(".", "")}.${cents}`);
}

/** A faded decimal point leaves a gap: "39. 80" and "86 00". */
function joinCents(text: string): string {
  const fixed = text.replace(/(\d)\. (\d{2})(?![\d.])/g, "$1.$2");
  return (fixed.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) < 3 ? fixed : fixed.replace(/(?<![\d.,])(\d{1,5}) (00)(?=\s*[A-Z]{0,3}\s*$)/gm, "$1.$2");
}

/** The currency printed on the bill, or "" if it does not say. Capitals only: "aed" can be OCR noise. */
function findCurrency(text: string): string {
  if (/₹|\bRs\.?\s?\d|\bINR\b|\b(CGST|SGST|IGST|GSTIN|FSSAI)\b/i.test(text)) return "INR";
  if (/€|\bEUR\b/.test(text)) return "EUR";
  if (/£\s?\d|\bGBP\b/.test(text)) return "GBP";
  if (/\bAED\b|\bDhs?\.?\s?\d/.test(text)) return "AED";
  if (/\bSGD\b|S\$\s?\d/.test(text)) return "SGD";
  if (/\bUSD\b/.test(text) || (text.match(/\$\s?\d/g)?.length ?? 0) > 1) return "USD";
  return "";
}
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
const ROUND = /round(ed|ing)?[\s-]*off|rounding|round\s*adj/i;
const TAX_TABLE = /(gst|tax|vat|hsn)\s*(summary|analysis|break\s*-?up|details)/i; // repeats amounts already counted
const WITHOUT_TAX = /exclu|before (tax|gst)|w\/?o (tax|gst)/i;
const PAID = /^\W*(cash|visa|master|card|debit|credit|upi|gpay|phonepe|paytm|amount paid|paid|tender\w*|payment|tl)\b/i;
const CHANGE = /\bchange\b|balance (due|returned)/i;
const STRONG_TOTAL = /grand\s*total|final\s*total|nett?\s*(payable|amount|total)|(amount|amt)\s*(payable|due)|total\s*(amount|amt|sales?|payable|due|fare|paid)|bill\s*amount|invoice\s*(total|value)|amount paid/i;
// Up to two scraps of misread background may stand before the word.
const TOTAL = /^\W*(?:\d{1,2} item\(?s?\)?\s+)?(?:(?!sub|gst|vat|tax|qty|net)\w{1,3}(?:\W*[|:=\\-]\W*|\s{2,})){0,2}(?:t[o0.]t[ae][l1i]\b|montant\b(?!\s*(?:tva|ht))|gesamt|summe\b|importe\b)/i;
const NOT_TOTAL = /total\s*(\d+\s*%|items?|qty|quantity|savings?|tax|c?s?gst|vat|discount|disc|units|pcs|saving)|item\s*count|qty\s*count|you saved|in words/i;
const HEADER = /(description|particulars|item|product)/i;
const HEADER_NUM = /(qty|quantity|rate|price|amount|mrp|total)/i;
const FEE = /service charge|delivery|shipping|packing|convenience fee|platform fee|handling/i;
const META = /gstin|invoice|bill no|receipt no|phone|mobile|ph[.:]|tel[.:]|email|@|www\.|address|order (no|id)|customer|fssai|\bpan\b|cin[.:]|date|time|cashier|\btrans[.:]|terminal|table no|state code|consumer|account no|ship to|bill to/i;
const FOOTER = /thank|visit again|terms|payment|paid by|upi|card|cash|change|authori[sz]|signature|e\.?\s?&\s?o|exchange|return/i;
const ADDRESS = /\b(road|rd|street|st|nagar|floor|sector|layout|cross|main|colony|marg|plot|shop no|complex|\d{6})\b/i;
const GENERIC = /^(tax\s*invoice|invoice|bill|cash\s*(memo|bill)|receipt|retail invoice|original.*|duplicate.*|estimate|welcome.*|bill of supply|.*for recipient.*)$/i;

function findMerchant(lines: string[]): { value: string; how: Certainty } {
  for (const l of lines) {
    const m = l.match(/(?:sold by|seller|merchant|billed by)\s*[:\-]\s*(.+)/i);
    if (m && /[a-z]{3}/i.test(m[1])) return { value: nameCase(tidy(m[1])), how: "labelled" };
  }
  const top = lines.slice(0, 8);
  const legal = top.find((l) => COMPANY.test(l) && !META.test(l) && !ADDRESS.test(l) && l.length < 60);
  for (const l of [...(legal ? [legal] : []), ...top.slice(0, 6)]) {
    const name = respace(tidy(l.replace(/tax invoice|cash memo|bill of supply/gi, "")), top);
    if ((name.match(/[a-z]/gi) ?? []).length < 3 || GENERIC.test(name) || META.test(name) || ADDRESS.test(name) || findDate(name)) continue;
    return { value: nameCase(name), how: "guess" };
  }
  return { value: "", how: "missing" };
}

const COMPANY = /\b(pvt|ltd|llp|sdn|bhd|inc|gmbh|enterprises?|traders?|trading|stores?|mart|supermarket|restaurant|electronics|pharmacy|medicals|hardware|bakery|bazaar)\b/i;

/** Logos are printed with wide gaps, so "HOME" can come out as "HOM E". Copy the spacing of the address line. */
function respace(name: string, top: string[]): string {
  const bare = (x: string) => x.replace(/\s/g, "").toLowerCase();
  for (const l of top) {
    const words = l.split(/\s+/);
    for (let n = 1; n <= Math.min(words.length, 6); n++) {
      const start = words.slice(0, n).join(" ");
      if (n < name.split(/\s+/).length && bare(start) === bare(name)) return start;
    }
  }
  return name;
}

/** "FRESH BASKET SUPERMARKET" reads better as a name; short ones like BESCOM are left alone. */
const nameCase = (s: string) => (s === s.toUpperCase() && s.includes(" ") ? s.toLowerCase().replace(/(^|[\s.&(-])[a-z]/g, (c) => c.toUpperCase()) : s);
const hasWord = (s: string) => /\p{L}{3,}/u.test(s);
const COLUMNS = /\b(total|prix|price|qty|rate|amount|mrp|tva)\b/i;
const tidy = (s: string) => s.replace(/\s{2,}.*/, "").replace(/^[^a-z0-9]+|[^a-z0-9.)&]+$/gi, "").trim();

function parseItem(raw: string, hasHsn: boolean, decimals: boolean): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const line = raw.replace(/^\s*\d{1,3}[.)]?\s+(?!x\s)(?=[a-z])/i, "").replace(/[|]/g, " ")
    .replace(/(\d\.\d{2})\s*[A-Z*]{1,2}\s*$/i, "$1").trim(); // a tax code after the price: "17.99 V"
  // Everything after the last word is numbers: "Cotton shirt  6205  2  899.00  1,798.00"
  const bare = line.match(/^([\d\s.,x×@*]+)$/i); // the name is on the line above: "2 x 68.00  136.00"
  const m = bare ? ["", "", line] : line.match(/^(.*?[a-z)\]"'][^\s]*)\s+((?:[x×@*]\s*)?(?:₹|rs\.?\s?)?-?\d[\d,.\s%₹x×@*]*(?:(?:nos?|pcs?|kgs?|gms?|ltrs?|units?|pack)\.?\s*[\d,.\s%₹x×@*]*)?)$/i);
  if (!m) return null;
  let [, name, tail] = m;
  // "Atta 5kg  1  265  265": a size stuck to its unit belongs to the name, not the numbers.
  const size = tail.match(/^\d+(?:\.\d+)?(?:kgs?|gms?|ltrs?|pcs?)\b\s*/i);
  if (size && amounts(tail.slice(size[0].length)).length) {
    name += ` ${size[0].trim()}`;
    tail = tail.slice(size[0].length);
  }
  if (/^\d+(?:\.\d+)?\s*(?:kgs?|gms?|g|ml|l|ltrs?|pcs?)$/i.test(tail.trim())) return null; // "Basmati rice 5kg" is only a name
  let nums = amounts(tail.replace(/\d+(\.\d+)?\s*%/g, " "));
  if (hasHsn && nums.length > 2 && nums[0] >= 100000 && nums[0] % 100 === 0 && nums[0] <= 9999999900) nums = nums.slice(1);
  if (!nums.length) return null;
  const total = nums.at(-1)!;
  if (total <= 0) return null;
  // Where prices show paise, a long whole number is a reference: "Autorisation A 790652".
  if (decimals && total >= 10000_00 && !/[.,]\d+\D*$/.test(tail)) return null;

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
    if (!found && nums.at(-2) === total) found = true; // the same amount twice is one piece
    check = !found;
  }
  if (bare && (check || nums.length < 2 || !DECIMAL.test(line))) return null;
  const unit = tail.match(/\b(kg|gm|ltr|pack)/i)?.[1].toLowerCase() ?? "";
  return { description: tidy(name), qty, unit, unitPrice, total, serial: "", warrantyMonths: 0, check };
}

/**
 * Choose the total by evidence, not by one word. Every line that could be the total votes for its
 * amount, and so do cash minus change, subtotal plus tax, and the sum of the rows.
 */
function pickTotal(lines: string[], decimals: boolean, fromSubtotal: number, fromRows: number, tax: number): { total: number; sure: boolean } {
  const votes = new Map<number, { points: number; kinds: Set<string>; at: number }>();
  const vote = (n: number, points: number, kind: string, at: number) => {
    if (!(n > 0)) return;
    const v = votes.get(n) ?? { points: 0, kinds: new Set<string>(), at };
    // The same kind of evidence twice counts for less than two different kinds.
    v.points += v.kinds.has(kind) ? 0.5 : points;
    v.kinds.add(kind);
    v.at = at;
    votes.set(n, v);
  };
  let paid = 0;
  for (const [at, l] of lines.entries()) {
    const isLabel = STRONG_TOTAL.test(l) || TOTAL.test(l);
    // "Total 14 90": a gap where the point was.
    const n = lastAmount(decimals && (isLabel || PAID.test(l)) ? l.replace(/(?<![\d.,])(\d{1,5}) (\d{2})\s*$/, "$1.$2") : l);
    if (n === undefined || n < 0 || /gstin/i.test(l)) continue;
    const total = isLabel && !NOT_TOTAL.test(l) && !SUBTOTAL.test(l) && !WITHOUT_TAX.test(l) && !DISCOUNT.test(l) && !(TAX.test(l) && !/inclu|total/i.test(l));
    if (CHANGE.test(l)) {
      if (paid > n && paid - n > 0) vote(paid - n, 3, "change", at);
      continue;
    }
    const kind = total ? "label" : PAID.test(l) ? "paid" : "";
    if (!kind) continue;
    if (kind === "paid") paid = n;
    const points = kind === "paid" ? 1.5 : 3 + (/grand|final|net|round|inclu|payable|due/i.test(l) ? 1 : 0);
    // Where the bill prints paise, "8600" is probably 86.00 with a faded point.
    if (decimals && !DECIMAL.test(l) && n >= 100_00) {
      vote(n, points * 0.4, kind, at);
      vote(Math.round(n / 100), points * 0.7, kind, at);
    } else vote(n, points, kind, at);
  }
  const support = (n: number, target: number, kind: string, points: number) => target > 0 && Math.abs(n - target) <= 5 && vote(n, points, kind, votes.get(n)!.at);
  for (const n of [...votes.keys()]) {
    support(n, fromSubtotal, "sum", 2.5);
    if (Math.abs(n - fromRows) <= 5 || Math.abs(n - fromRows - tax) <= 5) support(n, n, "rows", 2.5);
  }
  if (!votes.size && fromSubtotal > 0) return { total: fromSubtotal, sure: false };
  const [best] = [...votes].sort(([, a], [, b]) => b.points - a.points || b.at - a.at);
  return best ? { total: best[0], sure: best[1].kinds.size > 1 } : { total: 0, sure: false };
}

export function parseBill(original: string, engine: Extraction["engine"] = "ocr"): Extraction {
  const text = joinCents(plainDecimals(original));
  const currency = findCurrency(text);
  const cash = (n: number) => money(n, currency || "INR");
  const decimals = (text.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) >= 3;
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
  let subtotal = 0, discount = 0, tax = 0, roundOff = 0;
  const gstLines: number[] = [];
  let totalTax = 0;
  const headerAt = lines.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && amounts(l).length < 2);
  const summaryAt = lines.findIndex((l, i) => i > headerAt && (SUBTOTAL.test(l) || STRONG_TOTAL.test(l) || (TOTAL.test(l) && !NOT_TOTAL.test(l)) || (TAX.test(l) && !/gstin/i.test(l) && amounts(l).length > 0 && headerAt >= 0)) && lastAmount(l) !== undefined);
  const tableAt = lines.findIndex((l, i) => i > Math.max(summaryAt, 0) && summaryAt >= 0 && TAX_TABLE.test(l) && !DECIMAL.test(l));
  const summary = summaryAt < 0 ? [] : lines.slice(summaryAt, tableAt < 0 ? undefined : tableAt);
  for (const l of summary) {
    const n = lastAmount(l);
    if (n === undefined || /gstin/i.test(l)) continue;
    if (SUBTOTAL.test(l)) subtotal ||= n;
    else if (ROUND.test(l) && !/total/i.test(l)) roundOff = /\(\s*-|-\s*(₹|rs\.?)?\s*\d/i.test(l) ? -Math.abs(n) : n;
    else if (/total tax|tax amount|total\s*(c?s?gst|vat)/i.test(l)) totalTax ||= n;
    else if (NOT_TOTAL.test(l)) continue;
    else if (DISCOUNT.test(l)) discount += Math.abs(n);
    else if (WITHOUT_TAX.test(l)) subtotal ||= n;
    else if (STRONG_TOTAL.test(l) || TOTAL.test(l)) continue; // weighed in pickTotal
    else if (TAX.test(l)) gstLines.push(n);
  }
  tax = gstLines.reduce((a, b) => a + b, 0) || totalTax;
  if (tax) certainty.tax = "labelled";
  if (discount) certainty.discount = "labelled";

  // --- line items ---
  const items: ExtractedItem[] = [];
  const isUtility = bill.docType === "Utility bill";
  if (!isUtility) {
    const hasHsn = headerAt >= 0 && /hsn|sac/i.test(lines[headerAt]);
    const end = summaryAt < 0 ? lines.length : summaryAt;
    const body = lines.slice(headerAt + 1, end);
    const used = new Set<number>();
    /** A line that holds only an item's name, perhaps with its barcode. */
    const nameOn = (i: number) => {
      const l = body[i];
      if (!l || used.has(i) || DECIMAL.test(l) || !hasWord(l) || COLUMNS.test(l) || META.test(l) || FOOTER.test(l) || (headerAt < 0 && ADDRESS.test(l)) || findDate(l) || l === lines[0]) return "";
      return tidy(l.replace(/[|]/g, " ").replace(/\b\d{4,}\b/g, " ").trim());
    };
    for (const [n, l] of body.entries()) {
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
      const it = parseItem(l, hasHsn, decimals);
      if (!it) continue;
      if (!hasWord(it.description)) {
        // Many tills print the name above or below the price.
        const at = [n - 1, n + 1].find((i) => nameOn(i));
        if (at !== undefined) {
          it.description = nameOn(at);
          used.add(at);
        } else if (!/[a-z]{2}/i.test(it.description) || (headerAt < 0 && it.unitPrice === it.total && !it.check && amounts(l).length < 2)) continue; // a scrap, not an item
      }
      items.push({ ...it, ...classifyItem(it.description, bill.categoryId) });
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
  const charges = summary.filter((l) => FEE.test(l) && !TAX.test(l)).reduce((a, l) => a + (lastAmount(l) ?? 0), 0);
  const picked = pickTotal(summary, decimals, subtotal ? subtotal - discount + tax + roundOff + charges : 0, items.reduce((a, i) => a + i.total, 0) - discount + roundOff, tax);
  let total = picked.total;
  if (total) certainty.total = "labelled";
  // A row cannot cost far more than the whole bill. Either its decimal point was lost, or it is not a row.
  if (total) for (const i of [...items]) {
    if (i.total <= (total + discount) * 1.5 || !(picked.sure || (decimals && i.total % 100 === 0))) continue;
    if (i.total % 100_00 === 0 || i.total / 100 <= total) Object.assign(i, { total: Math.round(i.total / 100), unitPrice: Math.round(i.unitPrice / 100), check: i.check || i.total / 100 > total });
    if (i.total > (total + discount) * 1.5) items.splice(items.indexOf(i), 1);
  }
  const itemSum = items.reduce((a, i) => a + i.total, 0);
  const near = (a: number, b: number) => Math.abs(a - b) <= 100; // within ₹1, for rounding
  const adds = (t: number) =>
    near(itemSum - discount + roundOff + tax, t) || // tax added on top
    near(itemSum - discount + roundOff, t) || // prices already include tax, as with MRP
    near(itemSum + roundOff, t); // rows already show the discounted price
  if (total && !picked.sure && !(items.length && adds(total)) && !isUtility && !items.length) issues.push("Only one line on the bill supports this total. Please compare it with the original.");
  if (items.length && total && !adds(total)) {
    // OCR often reads the ₹ sign as a digit, turning ₹450 into 2450.
    const digits = String(total / 100);
    const stripped = toPaise(digits.slice(1));
    if (!picked.sure && stripped > 0 && adds(stripped)) {
      issues.push(`The total looked like ${cash(total)}, but the rows add up to ${cash(stripped)}, so that is what we filled in.`);
      total = stripped;
      certainty.total = "guess";
    } else {
      issues.push(`The rows add up to ${cash(itemSum)}, which does not match the total of ${cash(total)}. A row may be missing or misread.`);
    }
  }
  if (!total && items.length) {
    // Only offer the sum when every row checks out. A wrong total is worse than an empty box.
    if (items.some((i) => i.check || !hasWord(i.description))) issues.push("No printed total was found, and some rows are unclear, so the amount is left empty.");
    else {
      total = itemSum - discount + tax + roundOff;
      certainty.total = "guess";
      issues.push("No printed total was found. This one is the sum of the rows.");
    }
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

  const pay = [["UPI", /\bupi\b|gpay|google pay|phonepe|paytm/i], ["Card", /\bcard\b|\bcarte\b|\bemv\b|visa|mastercard|rupay/i], ["Cash", /\bcash\b(?!\s*(memo|bill))/i], ["Net banking", /net\s*banking|neft|imps/i]] as const;
  return {
    engine, text: original, currency, merchant: merchant.value, gstin: text.match(GSTIN)?.[0] ?? "", invoiceNo, date, dueDate, period,
    subtotal, discount, tax, roundOff, total,
    docType: bill.docType, categoryId: categoryId || UNSORTED,
    payMethod: isUtility ? "" : pay.find(([, re]) => re.test(text))?.[0] ?? "",
    items, certainty, issues,
  };
}

/** How far to trust a reading, used to choose between two readings of one photo. 3 means the bill adds up. */
export function trust(x: Extraction): number {
  const adds = x.items.length > 0 && !x.issues.some((i) => /add up|unclear|marked rows|No printed/.test(i));
  return (x.certainty.total === "labelled" ? 1 : 0) + (x.total && (adds || x.docType === "Utility bill") ? 2 : 0) + (x.date ? 0.4 : 0) + (x.merchant ? 0.2 : 0);
}
