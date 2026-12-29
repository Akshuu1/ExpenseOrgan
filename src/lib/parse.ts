import { classifyBill, classifyItem, UNSORTED } from "./categories";
import { dropSigns, findCurrency, THOUSANDTHS, WHOLE } from "./currency";
import { makeDate, MONTHS } from "./dates";
import { money, toPaise } from "./money";
import { datesToEnglish, findLanguage, fixSpelling, plainDigits, toEnglish } from "./words";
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
  return text.replace(/(?<![\d,.])(\d{1,3}),(\d{3})(?=\s*kg)/gi, "$1.$2").replace(/(?<![\d,.])([1-9]\d{0,2}(?:\.\d{3})+)(?![\d,.]|\s*kg)/gi, (n) => n.replaceAll(".", "")).replace(/(?<=\d)'(?=\d{3})/g, "").replace(/(?<![\d,.])(\d{1,3}(?:\.\d{3})+|\d+), ?(\d{2})(?![\d,.])/g, (_, whole: string, cents: string) => `${whole.replaceAll(".", "")}.${cents}`);
}

/** Some scripts come out glued to the price, "合計1,078", and German shops add a tax digit after it, "1.55 1". */
function spaceOut(text: string, language: string): string {
  if (language === "en") return text;
  let out = text.replace(/(?<=[\u0590-\u06ff\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])(?=\d[\d,.]*\s*$)/gm, "  ");
  if (language === "ar" || language === "he") out = out.replace(/\u200e|\u200f/g, "").replace(/[ \t]+/g, " ");
  // "0.51 B" with the B read as an 8, on a bill where the other prices carry a letter.
  if ((out.match(/[.,]\d{2} [A-Z]\s*$/gm)?.length ?? 0) >= 3) out = out.replace(/([.,]\d{2})8(?=\s*$)/gm, "$1");
  const coded = /(\d[.,]\d{2}) +[1-9]$/gm;
  return (out.match(coded)?.length ?? 0) >= 2 ? out.replace(coded, "$1") : out;
}

/** "Rp 25.000" is twenty-five thousand, and "KD 1.250" is one and a quarter. */
function plainGroups(text: string, currency: string): string {
  if (WHOLE.has(currency)) return text.replace(/(?<![\d,.])(\d{1,3}(?:\.\d{3})+)(?:,00)?(?![\d,.])/g, (_, n: string) => n.replaceAll(".", ""));
  if (THOUSANDTHS.has(currency)) return text.replace(/(?<![\d.])(\d[\d,]*\.\d{3})(?![\d.])/g, (n) => Number(n.replaceAll(",", "")).toFixed(2));
  return text;
}

/** A faded decimal point leaves a gap: "39. 80" and "86 00". */
function joinCents(text: string): string {
  const fixed = text.replace(/(\d)\. (\d{2})(?![\d.])/g, "$1.$2");
  return (fixed.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) < 3 ? fixed : fixed.replace(/(?<![\d.,])(\d{1,5}) (00)(?=\s*[A-Z]{0,3}\s*$)/gm, "$1.$2");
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

export function findDate(line: string, monthFirst = false): string {
  const us = monthFirst ? line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/) : null;
  if (us && makeDate(+us[3], +us[1], +us[2])) return makeDate(+us[3], +us[1], +us[2]);
  for (const [re, make] of DATE_PATTERNS) {
    const m = line.match(re);
    if (m && make(m)) return make(m);
  }
  return "";
}

const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/;
const SUBTOTAL = /sub[\s-]*total|taxable (value|amount)|total before tax/i;
const TAX = /\b(c\s?gst|s\s?gst|i\s?gst|ut\s?gst|cess|vat|gst|total tax|tax amount)\b|^\W*(sales\s*)?tax\b(?!\s*(invoice|id|no|code|reg))/i;
const DISCOUNT = /\b(discount|coupon|promo)\b/i;
const ROUND = /round(ed|ing)?[\s-]*off|rounding|round\s*adj/i;
const TAX_TABLE = /(gst|tax|vat|hsn)\s*(summary|analysis|break\s*-?up|details)/i; // repeats amounts already counted
const WITHOUT_TAX = /exclu|before (tax|gst)|w\/?o (tax|gst)/i;
const PAID = /^\W*(cash|visa|master|card|debit|credit|upi|gpay|phonepe|paytm|amount paid|paid|tender\w*|payment|tl|euro)\b/i;
const CHANGE = /\bchange\b|balance (due|returned)/i;
const STRONG_TOTAL = /total\s*refund|refund\s*(?:amount|total|due)|grand\s*total|final\s*total|nett?\s*(payable|amount|total)|(amount|amt)\s*(payable|due)|total\s*(amount|amt|sales?|payable|due|fare|paid)|bill\s*amount|invoice\s*(total|value)|amount paid/i;
// Up to two scraps of misread background may stand before the word.
const TOTAL = /^\W*(?:\d{1,2} item\(?s?\)?\s+)?(?:(?!sub|gst|vat|tax|qty|net)\w{1,3}(?:\W*[|:=\\-]\W*|\s{2,})){0,2}(?:t[o0.]t[ae][l1i]\b|montant\b(?!\s*(?:tva|ht))|gesamt|summe\b|importe\b)/i;
const NOT_TOTAL = /total\s*(\d+\s*%|items?|qty|quantity|savings?|tax|c?s?gst|vat|discount|disc|units|pcs|saving)|item\s*count|qty\s*count|you saved|in words/i;
const HEADER = /(description|particulars|item|product)/i;
const HEADER_NUM = /(qty|quantity|rate|price|amount|mrp|total)/i;
const FEE = /service charge|delivery|shipping|packing|packaging|loading|convenience fee|platform fee|handling/i;
const META = /gstin|invoice|bill no|receipt no|\b(?:(?:tele)?phone|mobile|mob)\b\s*(?:no\b|number\b|num\b|[.:]|\+|\(?\d{4,})|ph[.:]|tel[.:]|email|@|www\.|address|order (no|id)|customer|fssai|\bpan\b|cin[.:]|date|time|cashier|\btrans[.:]|terminal|table no|state code|consumer|account no|ship to|bill to/i;
/** Card slips and tills print long reference numbers. Nothing on such a line is ever money. */
const REFERENCE = /(op[eé]ration|op[eé]raci[oó]n|operazione|transaction|autori[sz]a\w*|authori[sz]ation|approval|auth|reference|ref|rrn|utr|txn|trans|terminal|merchant|batch|trace|stan|slip|member|token)\W{0,3}(num\w*|n[o°º]|nr|code|id|#|:)/iu;
const FOOTER = /thank|visit again|terms|payment|paid by|upi|card|cash|change|authori[sz]|signature|e\.?\s?&\s?o|exchange|return/i;
const ADDRESS = /\b(road|rd|street|st|nagar|floor|sector|layout|cross|main|colony|marg|plot|shop no|complex|\d{6})\b/i;
/** A heading or a labelled number, never small print such as "No refund" or "Refund policy". */
const REFUND = /^\W*(?:(?:tax|gst|sales?)\s+)?(?:credit\s*(?:note|memo)|refund|(?:sales?\s*)?return)(?:\s*(?:note|memo|receipt|slip|voucher|invoice))?\s*(?:$|(?:no|number|id|date|#)\b|[:#])|^\W*(?:total\s*refund(?:ed)?|refund(?:ed)?\s*(?:amount|total|due))\b.*\d|^\W*(?:(?:facture d.)?avoir|gutschrift|nota de cr[eé]dito|nota di credito|creditnota)\s*(?:$|n\W|nr|\d|:)/iu;
const CREDIT_NO = /(?:credit\s*(?:note|memo)|refund|return)\s*(?:receipt|slip|voucher)?\s*(?:no|number|id|#)\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i;
const AGAINST = /(?:against|original|orig\.?|ref(?:erence|\.)?|for)\s*(?:tax\s*)?(?:invoice|inv|bill|receipt|order)\s*(?:no|number|num|id|#)?\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i;
const GENERIC = /^(credit\s*(note|memo)|refund(\s*(note|receipt|slip|voucher))?|sales?\s*return|service\s*invoice|tax\s*invoice|invoice|bill|cash\s*(memo|bill)|receipt|retail invoice|original.*|duplicate.*|estimate|welcome.*|bill of supply|.*for recipient.*)$/i;

/** `lines` are in English and decide what a line is; `raw` has the bill's own words, which we keep. */
function findMerchant(lines: string[], raw: string[]): { value: string; how: Certainty } {
  for (const l of lines) {
    const m = l.match(/(?:sold by|seller|merchant|billed by)\s*[:\-]\s*(.+)/i);
    if (m && /[a-z]{3}/i.test(m[1])) return { value: nameCase(tidy(m[1])), how: "labelled" };
  }
  const top = lines.slice(0, 8).map((l, i) => ({ l, own: raw[i] }));
  const legal = top.find(({ l, own }) => (COMPANY.test(l) || COMPANY_ABROAD.test(own)) && !META.test(l) && !ADDRESS.test(l) && l.length < 60);
  for (const { l, own } of [...(legal ? [legal] : []), ...top.slice(0, 6)]) {
    const name = respace(tidy(own.replace(/tax invoice|cash memo|bill of supply/gi, "").replace(/^\W*[a-z]{1,2}\s+(?=\p{Lu}{3,})/u, "").replace(/\s+[#%*~|<>=]\S*\s*$/, "")), raw.slice(0, 8));
    if (!hasWord(name) || (name.match(/[\p{L}\p{M}]/gu) ?? []).length < (WIDE.test(name) ? 2 : 3) || GENERIC.test(tidy(l)) || GENERIC.test(name) || META.test(l) || ADDRESS.test(l) || STREET.test(own) || findDate(l)) continue;
    return { value: nameCase(name), how: "guess" };
  }
  return { value: "", how: "missing" };
}

const COMPANY_ABROAD = /\b(s\.?a\.?r\.?l|s\.?r\.?l|s\.?p\.?a|s\.a\.s?|ltda|sp\. z o\.o|a\.s|oy|ab|b\.v)\b\.?|株式会社|有限公司|주식회사|\(주\)/i;
const STREET = /stra(ss|ß|l)e\b|str\.\s*\d|\b(rue|calle|plaza|piazza|avenida|avda)\b|^\d{5}\s+\p{L}|[都道府県].{0,8}[市区町]|[省市].{1,8}[路街]/iu;
const COMPANY = /\b(pvt|ltd|llp|sdn|bhd|inc|gmbh|enterprises?|traders?|trading|stores?|mart|supermarket|restaurant|electronics|pharmacy|medicals|hardware|bakery|bazaar|markt|drogerie|apotheke|supermercado|mercado|farmacia|restaurante|ristorante|trattoria|boulangerie|pharmacie)\b/i;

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
const WIDE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; // one of these letters says as much as several of ours
const hasWord = (s: string) => /[\p{L}\p{M}]{3,}/u.test(s) || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2,}/.test(s);
const COLUMNS = /\b(total|prix|price|qty|rate|amount|mrp|tva)\b/i;
const tidy = (s: string) => s.replace(/\s{2,}.*/, "").replace(/^[^\p{L}\p{M}\d]+|[^\p{L}\p{M}\d.)&]+$/gu, "").trim();

function parseItem(raw: string, hasHsn: boolean, decimals: boolean): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const line = raw.replace(/^\s*\d{1,3}[.)]?\s+(?!x\s)(?=\p{L})/iu, "").replace(/[|]/g, " ")
    .replace(/\s%\d{1,2}(?=\s)/, " ") // the tax rate, printed before the price in Turkey
    .replace(/(\d\.\d{2})\s*[A-Z*&]{1,2}\s*$/i, "$1").trim(); // a tax code after the price: "17.99 V"
  // Everything after the last word is numbers: "Cotton shirt  6205  2  899.00  1,798.00"
  const bare = line.match(/^([\d\s.,x×@*]+)$/i); // the name is on the line above: "2 x 68.00  136.00"
  const m = bare ? ["", "", line] : line.match(/^(.*?[\p{L}\p{M})\]"'][^\s]*)\s+((?:[x×@*]\s*)?(?:₹|rs\.?\s?)?-?\d[\d,.\s%₹x×@*]*(?:(?:nos?|pcs?|kgs?|gms?|ltrs?|units?|pack|stk?|szt|uds?|шт|кг|个|個|コ|点|개|件|ชิ้น)\.?\s*[\d,.\s%₹x×@*]*)?)$/iu);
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
    // "0.375 kg  20.00  7.50": weights have three decimals, which amounts do not.
    const weight = Number(tail.match(/(?:^|\s)(\d{1,3}\.\d{3})(?!\d)/)?.[1] ?? 0);
    const rate = weight ? nums.find((p) => Math.abs(weight * p - total) <= 1) : undefined;
    if (rate) [qty, unitPrice, found] = [weight, rate, true];
    // "2  80.00  10.00  150.00": the third number is money off this row.
    for (let i = 0; i < nums.length - 2 && !found; i++) for (let j = i + 1; j < nums.length - 1 && !found; j++) {
      const off = (nums[i] / 100) * nums[j] - total;
      if (nums[i] > 0 && nums[i] <= 1000_00 && nums[i] % 100 === 0 && off > 0 && nums.some((n, k) => k !== i && k !== j && k < nums.length - 1 && Math.abs(n - off) <= 1)) [qty, unitPrice, found] = [nums[i] / 100, nums[j], true];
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
    if (REFERENCE.test(l)) continue;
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
  // Money handed over is not the price. If that is all we have and the rows cost less, trust neither.
  if (best && fromRows > 0 && fromRows < best[0] && best[1].kinds.size === 1 && best[1].kinds.has("paid")) return { total: 0, sure: false };
  return best ? { total: best[0], sure: best[1].kinds.size > 1 } : { total: 0, sure: false };
}

/** "Total 1 234.50": much of Europe leaves a gap at the thousands. Only safe where a line holds one amount. */
const joinThousands = (l: string, language: string) => (language !== "en" && (STRONG_TOTAL.test(l) || TOTAL.test(l) || PAID.test(l) || SUBTOTAL.test(l)) ? l.replace(/(?<![\d.,])(\d{1,3}(?: \d{3})+\.\d{2})(?!\d)/, (n) => n.replaceAll(" ", "")) : l);

export function parseBill(original: string, engine: Extraction["engine"] = "ocr", hint = ""): Extraction {
  const tidyText = plainDigits(original).replace(/[\u3040-\u30ff\u3400-\u9fff](?: [\u3040-\u30ff\u3400-\u9fff]){2,}/g, (w) => w.replaceAll(" ", ""));
  const language = hint || findLanguage(tidyText) || "en";
  const { code: currency, guess: guessed } = findCurrency(tidyText, language);
  const signless = currency === "INR" || !currency ? tidyText : dropSigns(language === "ja" ? tidyText.replace(/\\(?=\d)/g, "").replace(/(?<=\d)\s?[※軽*]/g, "") : tidyText);
  const text = joinCents(plainGroups(plainDecimals(spaceOut(signless, language)), currency));
  const cash = (n: number) => money(n, currency || "INR");
  const decimals = (text.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) >= 3;
  // Two copies, line by line: the bill's own words to show, and an English one for the rules to read.
  const own = text.split(/\r?\n/).map((l) => l.replace(/\t/g, "  ").trim().replace(/(?<!\S)\p{Lu}(?: \p{Lu}){3,}(?!\S)/gu, (w) => w.replaceAll(" ", ""))).filter(Boolean); // "S U M M E"
  const lines = own.map((l) => joinThousands(toEnglish(datesToEnglish(l, language), language).trim(), language));
  const english = lines.join("\n");
  const monthFirst = currency === "USD" && language === "en";
  const dateOn = (l: string) => findDate(l, monthFirst);
  // Six digits are an Indian PIN code, but in Vietnam or Indonesia they are the price of lunch.
  const isAddress = (l: string, i: number) => (language === "en" ? ADDRESS.test(l) : ADDRESS.test(l.replace(/\d{6}/g, "")) || STREET.test(i < 0 ? l : own[i]));
  const issues: string[] = [];
  const certainty: Extraction["certainty"] = {
    merchant: "missing", date: "missing", total: "missing", invoiceNo: "missing", tax: "missing", discount: "missing", dueDate: "missing",
  };

  const merchant = findMerchant(lines, own);
  certainty.merchant = merchant.how;
  const bill = classifyBill(toEnglish(merchant.value, language), english);

  let invoiceNo = "";
  let date = "";
  let dueDate = "";
  let period = "";
  // "Revised invoice ... replaces Invoice No: CR/900"
  const corrects = english.match(/(?:replaces?|supersedes?|in lieu of|cancels|(?:revision|correction|amendment)\s*(?:of|to|for))\s*(?:the\s*)?(?:original\s*)?(?:tax\s*)?(?:invoice|bill)\s*(?:no|number|#)?\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i)?.[1] ?? "";
  const numbers = new Set<string>();
  const refund = lines.some((l) => REFUND.test(l));
  let refundFor = "";
  for (const l of lines) {
    if (refund) {
      const against = l.match(AGAINST)?.[1] ?? "";
      const mine = l.match(CREDIT_NO)?.[1] ?? "";
      if (against && !dateOn(against)) refundFor ||= against;
      if (mine && !dateOn(mine)) invoiceNo ||= mine;
    }
    const inv = l.match(/(?:invoice|bill|receipt|order|inv)\s*(?:no|number|num|id|#)?\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i);
    if (inv && inv[1].length > 2 && !dateOn(inv[1]) && inv[1] !== invoiceNo && inv[1] !== corrects) {
      if (/(?:invoice|bill)\s*(?:no|number)\b/i.test(l)) numbers.add(inv[1]);
      // On a refund, a plain "Invoice No" is the bill being refunded.
      if (refund) refundFor ||= inv[1];
      else invoiceNo ||= inv[1];
    }
    if (/due\s*(date|on|by)|pay\s*(by|before)|last date/i.test(l)) {
      const at = l.search(/due\s*(date|on|by)|pay\s*(by|before)|last date/i);
      dueDate ||= dateOn(l.slice(at));
      if (!date && /date/i.test(l.slice(0, at))) date = dateOn(l.slice(0, at));
      continue;
    }
    if (/billing\s*period|bill\s*period|\bperiod\b/i.test(l)) {
      period ||= l.replace(/.*?period\s*[:\-]?\s*/i, "").trim();
      continue;
    }
    if (!date && /date|dt[.:]|dated/i.test(l) && !/expiry|exp\.|mfg|delivery date/i.test(l)) date = dateOn(l.slice(l.search(/date|dt[.:]/i))) || dateOn(l);
  }
  if (date) certainty.date = "labelled";
  else {
    date = lines.map(dateOn).find((d) => d && d !== dueDate) ?? "";
    if (date) certainty.date = "guess";
  }
  // One misread digit in a photo still makes a valid date, so only a date printed twice is sure.
  if (engine === "ocr" && date && lines.filter((l) => dateOn(l) === date).length < 2) certainty.date = "guess";
  if (invoiceNo) certainty.invoiceNo = "labelled";
  if (dueDate) certainty.dueDate = "labelled";

  // --- money summary ---
  let subtotal = 0, discount = 0, tax = 0, roundOff = 0;
  const gstLines: number[] = [];
  let totalTax = 0;
  const headerAt = lines.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && amounts(l).length < 2);
  const summaryAt = lines.findIndex((l, i) => i > headerAt && (SUBTOTAL.test(l) || STRONG_TOTAL.test(l) || (TOTAL.test(l) && !NOT_TOTAL.test(l)) || (TAX.test(l) && !/gstin/i.test(l) && amounts(l).length > 0 && (headerAt >= 0 || language !== "en"))) && lastAmount(l) !== undefined);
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
    else if (TAX.test(l)) {
      // "CGST 180.00 SGST 180.00" on one line: both halves are tax.
      const halves = [...l.matchAll(/\b(?:[csi]|ut)\s?gst\b[^\d₹]*(?:[\d.]+\s*%)?[^\d]*(\d[\d,]*\.\d{2})(?!\d)/gi)].map((m) => toPaise(m[1]));
      if (halves.length > 1) gstLines.push(...halves);
      else gstLines.push(n);
    }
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
    const bodyOwn = own.slice(headerAt + 1, end);
    const used = new Set<number>();
    /** A line that holds only an item's name, perhaps with its barcode. */
    const nameOn = (i: number) => {
      const l = body[i];
      if (!l || used.has(i) || DECIMAL.test(l) || !hasWord(l) || COLUMNS.test(l) || META.test(l) || FOOTER.test(l) || (headerAt < 0 && isAddress(l, headerAt + 1 + i)) || findDate(l) || l === lines[0]) return "";
      // Scraps of background can stand beside the name, so keep the part with the most letters.
      const parts = bodyOwn[i].replace(/[|]/g, " ").replace(/\b\d{4,}\b/g, "  ").split(/\s{2,}/);
      const letters = (x: string) => x.match(/[\p{L}\p{M}]/gu)?.length ?? 0;
      return tidy(parts.reduce((a, b) => (letters(b) > letters(a) ? b : a)));
    };
    let inSerials = false;
    for (const [n, l] of body.entries()) {
      const last = items.at(-1);
      const label = l.match(/(?:serial|s\/n|sr\.? ?no|imei)\s*(?:no|number)?s?\b(.*)/i);
      const codes: string[] = (label ? label[1] : inSerials ? l : "").split(/[\s,;:]+/).filter((c) => /^(?=.*\d)[A-Z0-9-]{5,}$/i.test(c));
      // A long list runs on to the next line, which then holds nothing else.
      const listed: boolean = !!last && codes.length > 0 && (!!label || codes.length === l.split(/[\s,;:]+/).filter(Boolean).length);
      inSerials = listed;
      if (last && listed) {
        last.serial = [...new Set([...last.serial.split(", "), ...codes])].filter(Boolean).join(", ");
        if (!/warranty/i.test(l)) continue;
      }
      const w = l.match(/(\d+)\s*(year|yr|month)s?\b[^\d]*warranty|warranty\s*[:\-]?\s*(\d+)\s*(year|yr|month)/i);
      const priced = DECIMAL.test(l) && !!w; // "Extended Warranty 2 Years  1  3999.00" is something bought
      if (w && last && !priced) {
        last.warrantyMonths ||= Number(w[1] ?? w[3]) * (/month/i.test(w[2] ?? w[4]) ? 1 : 12);
        continue;
      }
      if (META.test(l) || REFERENCE.test(l) || GSTIN.test(l) || (headerAt < 0 && (FOOTER.test(l) || isAddress(l, headerAt + 1 + n) || findDate(l)))) continue;
      if (language !== "en" && decimals && !DECIMAL.test(l)) continue; // no price on this row
      // "2 Stk x 0.99" or "0.345 kg x 12.90" printed under the row it explains.
      const count = l.match(/^\s*(\d+(?:\.\d{1,3})?)\s*(\p{L}{0,5})\.?\s*[x×*@]\s*(\d+(?:\.\d{1,2})?)(?:\s*\/?\s*\p{L}{0,4})?\s*$/iu);
      if (count && last && Math.abs(Number(count[1]) * Number(count[3]) * 100 - last.total) <= 2) {
        Object.assign(last, { qty: Number(count[1]), unitPrice: toPaise(count[3]), unit: /^kg$/i.test(count[2]) ? "kg" : last.unit });
        continue;
      }
      if (count?.[2] && last) continue; // the same, but misread: no new row
      // Bottles brought back and price cuts sit among the rows as minus amounts: "-2.00 A" or "0.25-".
      const minus = l.match(/\p{L}.*?(?:-\s?(\d+\.\d{2})|(\d+\.\d{2})\s?-)\s*[A-Z]?$/u);
      if (minus && items.length + n > 0) {
        discount += toPaise(minus[1] ?? minus[2]);
        continue;
      }
      const it = parseItem(bodyOwn[n], hasHsn, decimals);
      if (!it) continue;
      if (!hasWord(it.description)) {
        // Many tills print the name above or below the price.
        const at = [n - 1, n + 1].find((i) => nameOn(i));
        if (at !== undefined) {
          it.description = nameOn(at);
          used.add(at);
        } else if (!/\p{L}{2}/u.test(it.description) || (headerAt < 0 && it.unitPrice === it.total && !it.check && amounts(l).length < 2)) continue; // a scrap, not an item
      }
      it.description = fixSpelling(it.description);
      const kind = classifyItem(it.description, bill.categoryId);
      const plan = /extended\s*warranty|warranty\s*(?:plan|pack|extension)|protection\s*plan|\bamc\b/i.test(it.description);
      if (plan) kind.kind = "service"; // a promise, not a thing to own
      else if (priced) it.warrantyMonths = Number(w[1] ?? w[3]) * (/month/i.test(w[2] ?? w[4]) ? 1 : 12);
      items.push({ ...it, ...kind });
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
  const taxInside = language !== "en" && currency !== "INR"; // shelf prices abroad mostly include the tax
  const picked = pickTotal(summary, decimals, subtotal ? (taxInside ? subtotal : subtotal - discount + tax + roundOff + charges) : 0, items.reduce((a, i) => a + i.total, 0) - discount + roundOff, tax);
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
    if ((!currency || currency === "INR") && !picked.sure && stripped > 0 && adds(stripped)) {
      issues.push(`The total looked like ${cash(total)}, but the rows add up to ${cash(stripped)}, so that is what we filled in.`);
      total = stripped;
      certainty.total = "guess";
    } else {
      issues.push(`The rows add up to ${cash(itemSum)}, which does not match the total of ${cash(total)}. A row may be missing or misread.`);
    }
  }
  if (!total && items.length) {
    // Only offer the sum when every row checks out. A wrong total is worse than an empty box.
    if (items.some((i) => i.check || !hasWord(i.description) || (engine === "ocr" && !decimals && i.total < 10_00))) issues.push("No printed total was found, and some rows are unclear, so the amount is left empty.");
    else {
      total = itemSum - discount + tax + roundOff;
      certainty.total = "guess";
      issues.push("No printed total was found. This one is the sum of the rows.");
    }
  }
  if (items.some((i) => i.check)) issues.push("On the marked rows, quantity × price does not equal the row total.");
  if (guessed && currency) issues.push(`The currency is not printed clearly. ${currency} is our guess from the language, so please check it.`);
  if (!currency && language !== "en") issues.push("The currency was not clear, so your main one is filled in. Please check it.");
  if (language !== "en" && subtotal && total && subtotal !== total && Math.abs(subtotal - discount + tax + roundOff + charges - total) > 5) subtotal = 0; // a row of the tax table, not a subtotal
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
  // A payment screen shows one amount and who got it, with no word such as "total".
  let shop = merchant.value;
  let payment = false;
  if (!total && !items.length && /payment (?:successful|completed|done)|transaction successful|paid successfully|money sent|(?:^|\n)\W*paid to\b/i.test(english)) {
    const paidOut = lines.map((l) => l.match(/^\W{0,2}(?:₹|rs\.?)\s?(\d[\d,]*(?:\.\d{1,2})?)$/i)?.[1]).filter((x): x is string => !!x);
    if (new Set(paidOut).size === 1) {
      payment = true;
      total = toPaise(paidOut[0]);
      certainty.total = "guess";
      const at = lines.findIndex((l) => /^\W*paid to\b/i.test(l));
      const to = at < 0 ? "" : tidy(own[at].replace(/^\W*paid to\W*/i, "")) || tidy(own[at + 1] ?? "");
      if (hasWord(to)) [shop, certainty.merchant] = [to, "labelled"];
      const was = issues.findIndex((i) => /^No total/.test(i));
      if (was >= 0) issues.splice(was, 1);
      issues.push("This looks like a payment screen, not a bill. If you also have the bill, save only one of them so the money is counted once.");
    }
  }
  // An advance counts only when the printed balance proves it.
  const amountOn = (re: RegExp) => { const l = lines.find((x) => re.test(x) && lastAmount(x)); return l ? lastAmount(l)! : 0; };
  const advance = amountOn(/\b(?:advance|deposit|part\s*payment|amount received|already paid)\b/i);
  const balance = amountOn(/\bbalance\s*(?:due|payable|amount|to pay)?\b/i);
  const paid = advance && balance && advance + balance === total ? advance : 0;
  const totals = lines.filter((l) => (STRONG_TOTAL.test(l) || TOTAL.test(l)) && !NOT_TOTAL.test(l) && !SUBTOTAL.test(l) && lastAmount(l)).length;
  if (!refund && numbers.size + (invoiceNo && !numbers.has(invoiceNo) ? 1 : 0) > 1 && totals >= numbers.size) issues.unshift(`This file seems to hold ${numbers.size} separate bills (${[...numbers].slice(0, 5).join(", ")}). Only one is filled in here, so add the others separately.`);
  const problem = english.match(/^\W*(?:problem|complaint|fault|issue|defect)\s*(?:reported)?\s*[:\-]\s*(.{3,120}?)(?:\s{3,}.*)?$/im)?.[1].trim() ?? "";
  const cover = english.match(/warranty\s+(?:on|for|of)\s+([a-z][a-z &]{2,40}?)\s*[:\-]?\s*(\d{1,3})\s*(month|year|yr)/i) ?? null;
  const repairWarranty = cover ? { months: Number(cover[2]) * (/month/i.test(cover[3]) ? 1 : 12), covers: tidy(cover[1]) } : undefined;
  return {
    refund, refundFor, corrects, paid, problem, repairWarranty,
    engine, text: original, language, currency, merchant: shop, gstin: text.match(GSTIN)?.[0] ?? "", invoiceNo, date, dueDate, period,
    subtotal, discount, tax, roundOff, total,
    docType: payment ? "Payment" : bill.docType, categoryId: categoryId || UNSORTED,
    payMethod: isUtility ? "" : pay.find(([, re]) => re.test(english))?.[0] ?? "",
    items, certainty, issues,
  };
}

/** How far to trust a reading, used to choose between two readings of one photo. 3 means the bill adds up. */
export function trust(x: Extraction): number {
  const adds = x.items.length > 0 && !x.issues.some((i) => /add up|unclear|marked rows|No printed/.test(i));
  return (x.certainty.total === "labelled" ? 1 : 0) + (x.total && (adds || x.docType === "Utility bill") ? 2 : 0) + (x.date ? 0.4 : 0) + (x.merchant ? 0.2 : 0);
}
