import { classifyBill, classifyItem, isKept, UNSORTED } from "./categories";
import type { Choice } from "./ranker";
import { suggestSpelling, topicOf } from "./spelling";
import { dropSigns, findCurrency, THOUSANDTHS, WHOLE, pointsAreThousands } from "./currency";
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
const DECIMAL = /\d\.\d{2}(?!\d|(?:l|ltr|kg|gm?|ml|mm|cm|m|mtr|inch)\b|-\d)/i; // "2.25L" is a size

/**
 * Much of Europe prints 1.234,50 where India prints 1,234.50. Indian grouping never leaves two
 * digits after the last comma, so "29,96" can only be a decimal. Rewrites those bills to our style.
 */
function plainDecimals(text: string): string {
  text = text.replace(/，/g, ",").replace(/(?<![\d.,])(\d{1,3}), (\d{3})(?=\s*(?:$|\s{2}|[门円원]))/gm, "$1,$2"); // "56, 730"
  // "1 767,34" has a gap at the thousands, and "1.566.00" a point where the comma belongs.
  text = text.replace(/(?<![\d.,])(\d{1,3}(?: \d{3})+)(?=,\d{2}(?!\d))/g, (n) => n.replaceAll(" ", "")).replace(/(?<![\d.,])(\d{1,3})\.(\d{3})\.(\d{2})(?![\d.,])/g, "$1,$2.$3");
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
  if (WHOLE.has(currency) || (!currency && pointsAreThousands(text))) return text.replace(/(?<![\d,.])(\d{1,3}(?:\.\d{3})+)(?:,00)?(?![\d,.])/g, (_, n: string) => n.replaceAll(".", ""));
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
  if (/[।|]\d{1,2}[/.-]\d/.test(line)) return ""; // a stroke that may be the 1 of 14: better no date than a wrong one
  const us = monthFirst ? line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/) : null;
  if (us && makeDate(+us[3], +us[1], +us[2])) return makeDate(+us[3], +us[1], +us[2]);
  for (const [re, make] of DATE_PATTERNS) {
    const m = line.match(re);
    if (m && make(m)) return make(m);
  }
  return "";
}

/**
 * A date with its year cut off at the edge of the photo, "05/05/2", or with a slash read as a 1, "05105/25".
 * Gives the whole date when the year is there, otherwise only month and day.
 */
export function findPartDate(line: string): { date: string; dayMonth: string } | null {
  const m = line.match(/(?<![\d./-])([0-3]?\d)(?:([/-])|[1lI|])([01]\d)\s?([/-])\s?(\d{0,4})(?![\d/.-])/);
  if (!m || (m[2] && m[2] !== m[4])) return null;
  const [day, month] = [+m[1], +m[3]];
  if (!makeDate(2024, month, day)) return null;
  const whole = m[5].length === 2 || m[5].length === 4 ? makeDate(+m[5], month, day) : "";
  return { date: m[5] === "20" ? "" : whole, dayMonth: `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d][ZX][A-Z\d]\b/; // the X is for bills that print it half hidden, "07BGUPD3647XXXX"
const SUBTOTAL = /sub[\s-]*total|^\W*(?:items?|food|beverages?) total\b|taxable (value|amount)|^\W*taxable\W*(?:rs\.?|₹)?\s*[\d,.]+\s*$|total before tax|^\W*gross(?:\s+(?:total|amount|amt|value))?\W*(?:rs\.?|₹)?\s*[\d,.]+\s*$/i;
const TAX = /\b(c\s?gst|s\s?gst|i\s?gst|ut\s?gst|cess|vat|gst|total tax|tax amount)\b|^\W*(sales\s*)?tax(?:es)?\b(?!\s*(invoice|id|no|code|reg))/i;
const DISCOUNT = /\b(discount|coupon|promo|concession|rebate)\b/i;
/** Words for a price cut that a thing could also be called by. The sums have to agree before a row is taken for one. */
const MONEY_OFF = /%|\b(?:off|less|offers?|member\w*|sav(?:e|ed|ings?)|schemes?|loyalty|redeem\w*|cash ?back|vouchers?|festive|sale|deal|benefit|flat|disc)\b/i;
const ROUND = /round(ed|ing)?[\s-]*off|rounding|round\s*adj/i;
const TAX_TABLE = /(gst|tax|vat|hsn)\s*(summary|analysis|break\s*-?up|details)/i; // repeats amounts already counted
const WITHOUT_TAX = /exclu|before (tax|gst)|w\/?o (tax|gst)/i;
const PAID = /^\W*(cash|visa|master|card|debit|credit|upi|gpay|phonepe|paytm|amount paid|paid|tender\w*|payment|tl|euro)\b/i;
const CHANGE = /\bchange\b|balance (due|returned)/i;
const STRONG_TOTAL = /^\W*(?:amount|amt)\.?\s*(?:\((?:rs\.?|inr|₹)\))?\s*[:=]\s*(?:rs\.?|inr|₹)?\s*\d|total\s*refund|refund\s*(?:amount|total|due)|grand\s*total|final\s*total|\bto\s*pay\b(?=[\s:.₹]*\d)|nett?\W*(payable|amount|amt|total)|(amount|amt)\s*(payable|due)|total\s*(amount|amt|sales?|payable|due|fare|paid|bill)|bill\s*(?:amount|total)|invoice\s*(?:total|value|amount|amt)|amount paid|you paid\b|discounted fare/i;
// Up to two scraps of misread background may stand before the word.
const TOTAL = /^\W*(?:\d{1,2} item\(?s?\)?\s+)?(?:(?!sub|gst|vat|tax|qty|net)\w{1,3}(?:\W*[|:=\\-]\W*|\s{2,})){0,2}(?:t[o0.]t[ae][l1i]\b|montant\b(?!\s*(?:tva|ht))|gesamt|summe\b|importe\b)/i;
const NOT_TOTAL = /total\s*(\d+\s*%|items?|qty|quantity|savings?|tax|c?s?gst|vat|discount|disc|units|pcs|saving|distance|(?:travel |wait(?:ing)? |ride )?time|duration|km)|item\s*count|qty\s*count|you saved|in words/i;
const HEADER = /(\bservices?\s{2,}|\bmedicines?\s{2,}|\bdrug name|d[ie]scri?ption|particulars|item|product|goods|commodity|\bhsn\b)/i;
const HEADER_NUM = /(qty|quantity|\bamt\b|rate|price|amount|mrp|total)/i;
const FEE = /(?:serv(?:ice|\.)?|srv\.?) ?ch(?:arge|a?rgs?|g|\b)|freight|delivery|shipping|packing|packaging|loading|convenience fee|platform fee|handling/i;
const META = /gstin|invoice|bill no|receipt no|\b(?:(?:tele)?phone|mobile|mob)\b\s*(?:no\b|number\b|num\b|[.:]|\+|\(?\d{4,})|ph[.:]|tel[.:]|email|\S@\S|www\.|address|order (no|id)|customer|fssai|\bpan\b|cin[.:]|date(?!s\b)|time|cashier|\btrans[.:]|terminal|table no|state code|consumer|account no|ship to|bill to/i;
/** Bank details, addresses and small print. They hold numbers, but nobody bought them. */
/** The summing up at the foot of a bill, which can look like a row: "Total Qty  2  101.76". */
const SUMMING_UP = /^\W*(?:(?:tot(?:al)?\.? (?:qty|quantity|items?)|sub\W?t[o0][a-z0-9]{1,3}|item count|round(?:ing|ed)? ?(?:adj\w*|off)?|(?:no )?gst(?: \w{1,3}){0,2}(?: (?:amt|amount))?)\W*(?:rm)?[\d.,:\s@%-]*|(?:8|10)%対象.*)$/i;
const NOT_BOUGHT = /^\W*(?:(?:rate|volume|density|quantity|qty|pump|nozzle)\b[^\d:]*:|(?:(?:no\.? of|total)\s+)?items?\s*[:(]\s*\d)|\b(ifsc|swift|micr|branch|bank name|upi ?id|jurisdiction|declaration|place of supply|reverse charge|e-?way|vehicle (?:no|number)|our risk|subject to|terms (?:&|and|of))\b|^\W*(?:state|a\/c|pin ?code)\b(?! bank)|^\W*(?:vehicle|policy ?holder|insured|patient|passenger|guest|student|consumer)\b[^:]*:/i;
/** Card slips and tills print long reference numbers. Nothing on such a line is ever money. */
const REFERENCE = /(op[eé]ration|op[eé]raci[oó]n|operazione|transaction|autori[sz]a\w*|authori[sz]ation|approval|auth|reference|ref|rrn|utr|txn|trans|terminal|merchant|batch|trace|stan|slip|member|token)\W{0,3}(num\w*|n[o°º]|nr|code|id|#|:)|tot\s*:\s*0{3,}\d{4,}/iu;
/** A row that is only the tax, printed among the things bought: "Taxes (GST 5%)  20.86". */
const TAX_ROW = /^\W*(?:tax(?:es)?|[csi]?\s?gst|vat)\b[\s\d.%@()]*(?:(?:[csi]?gst|vat)\b[\s\d.%@()]*)?$/i;
/** Tickets and trips have no bill number. The number printed on them does the same job. */
const OTHER_NO = /\b(?:cash\s*memo|folio|pnr|ticket|booking|trip|ride|job\s*card)\s*(?:no\b|number\b|id\b|#)\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i;
const FOOTER = /thank|visit again|terms|payment|paid by|upi|card|cash|change|authori[sz]|signature|e\.?\s?&\s?o|exchange|return/i;
const ADDRESS = /\b(road|rd|street|st|nagar|floor|sector|layout|cross|main|colony|marg|plot|shop no|complex|\d{6})\b/i;
/** A heading or a labelled number, never small print such as "No refund" or "Refund policy". */
const REFUND = /^\W*(?:(?:tax|gst|sales?)\s+)?(?:credit\s*(?:note|memo)|refund|(?:sales?\s*)?return)(?:\s*(?:note|memo|receipt|slip|voucher|invoice))?\s*(?:$|(?:no|number|id|date|#)\b|[:#])|^\W*(?:total\s*refund(?:ed)?|refund(?:ed)?\s*(?:amount|total|due))\b.*\d|^\W*(?:(?:facture d.)?avoir|gutschrift|nota de cr[eé]dito|nota di credito|creditnota)\s*(?:$|n\W|nr|\d|:)/iu;
const CREDIT_NO = /(?:credit\s*(?:note|memo)|refund|return)\s*(?:receipt|slip|voucher)?\s*(?:no|number|id|#)\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i;
const AGAINST = /(?:against|original|orig\.?|ref(?:erence|\.)?|for)\s*(?:tax\s*)?(?:invoice|inv|bill|receipt|order)\s*(?:no|number|num|id|#)?\s*[.:#-]*\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)/i;
const GENERIC = /^(credit\s*(note|memo)|refund(\s*(note|receipt|slip|voucher))?|sales?\s*return|service\s*invoice|tax\s*invoice|invoice|bill|cash\s*(memo|bill)|receipt|retail invoice|original.*|duplicate.*|estimate|welcome.*|purchase\s*(?:bill|invoice)|bill of supply|.*for recipient.*|(?:order|bill|payment) (?:summary|details)|(?:recharge|payment|order|transaction|booking) (?:successful|confirmed|completed|placed|receipt)|fee receipt|paid to|(?:your )?(?:trip|ride) (?:receipt|summary|details)|your (?:receipt|order|bill|invoice))$/i;

/** The number of the company in the register, printed behind its name: "(519537-X)". */
const REG_NO = /(?<=\p{L}.*?)[\s(]*(?:(?:co\.?\s*)?(?:reg|no)\.?\s*:?\s*)?\b[\dIl]{5,7}\s?[-·~]?\s?[A-Z]\b\)?(?:\s*\([A-Z]{2,4}\))?\s*$|(?<=\p{L}.*?)\s*\((?:\d{5,7}|GST)[^)]*\)?\s*$/iu;
const LEGAL = /\b(pvt|private limited|ltd|llp|sdn|bhd|s\/b|inc|gmbh|llc|plc)\b|บริษัท|ห้างหุ้นส่วน/i;
const TABLE_TOP = /\b(?:description|items?|particulars|product|name)\b.*\b(?:qty|quantity|rate|price|amount|hsn)\b|\bqty\b.*\b(?:price|amount)\b|品名|数量.*単価/i;
const COUNTED = /\b(qty|quantity|nos?|pcs|units?|rate|price|mrp|each|hours?|days?|wt|weight)\b/i;
const LEGAL_WORDS = /\b(pvt|private|limited|ltd|llp|sdn|bhd|inc|gmbh|llc|plc)\b/gi;
const EAST = /株式会社|有限会社|合同会社|有限公司|주식회사|\(주\)/;
/** The rest of a name that did not fit on one line. */
const GOES_ON = /^\W*(?:co\.?\s*)?(?:\([A-Z]+\)\s*)?(?:(?:restaurant|holdings)\s+)?(?:sdn|bhd|pvt|private limited|ltd|llp|s\/b|enterprise)\b|^\W*(?:trading|enterprises?|restaurant|parking|station|stores?|hospital|pharmacy|medicals?|supermarket)\W*$/i;
const BUYER = /\b(?:bill(?:ed)?|ship(?:ped)?|sold) to\b|\b(?:buyer|consignee)\b|^\W*to\s*:|御中|様|귀하|ลูกค้า/i;
const PLACE_ABROAD = /\b(?:jalan|jln|jl|lorong|persiaran|lebuh(?:raya)?|kawasan)\b|\b(?:lot|unit|no)\b\W*[a-z]?-?\d|^\W*\d+[a-z]?\s*,|\b(?:taman|tmn)\b/i;
const SMALL_PRINT = /goods sold|not return|\bthank|\btq\b|\bwarning\b|\berror\b|home of|please (?:call|come|visit)|feedback|redeem|shopping with|合計|品名|請求|^\W*(?:item|state|pos|bill|company|co)\b\W*(?:no\b.*|:.*)?$|\bre[gf]\w*\.?\s*n[o0]\b|^\W*(?:tax|inv\w*|cash sales?|total|gst|cele)\W*$|\d[.,]\d{2}\b|\boriginal\b/i;
const OTHER_LETTERS = /[\u0600-\u06ff\u0900-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g;
const cleanName = (s: string) => s.replace(/^\W*(?:(?:own(?:er|ed)?|managed|operated)\s*by|dimiliki(?:\s*oleh)?)\b\W*|^\W*#\d+\s*/i, "").replace(/tax invoice|cash memo|bill of supply/gi, "").replace(/^\W*[a-z]{1,2}\s+(?=\p{Lu}{3,})/u, "").replace(/\s+[#%*~|<>=]\S*\s*$/, "").replace(/_/g, " ");
/** Whether a line near the top cannot be what the shop is called. */
function notName(l: string, own: string): boolean {
  if (l === PLAIN) return false; // markNames has already looked at it
  const name = tidy(cleanName(own)), flat = l.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  l = l.replace(/\b(?:\w+(?:date|time)|(?:date|time)(?!d\b|\d)\w+)\b/gi, ""); // "Timeless Kitchen" is no time
  if ((name.replace(LEGAL_WORDS, "").match(/[\p{L}\p{M}]/gu) ?? []).length < (WIDE.test(name) ? 2 : 3) || !hasWord(name) || GENERIC.test(tidy(flat)) || GENERIC.test(name) || KIND_OF_PLACE.test(l) || GSTIN.test(l) || META.test(l) || SMALL_PRINT.test(flat) || SMALL_PRINT.test(own)) return true;
  if (/@|^\s*\d{1,3}\s?[x×]\s/i.test(own)) return true;
  return TOTAL.test(l) && !COMPANY.test(l) || !LEGAL.test(own) && (ADDRESS.test(l) || STREET.test(own) || PLACE_ABROAD.test(l)) || !!findDate(l);
}

/** `lines` are in English and decide what a line is; `raw` has the bill's own words, which we keep. */
function findMerchant(lines: string[], raw: string[]): { value: string; how: Certainty } {
  for (const [i, l] of lines.entries()) {
    // "Sold By:    Shipping Address:" are two columns, and the names stand below them.
    const col = l.split(/\s{2,}/).findIndex((c) => /^\W*(?:sold by|seller|billed by)\W*$/i.test(c));
    const under = col < 0 ? "" : tidy(raw[i + 1]?.split(/\s{2,}/)[col] ?? "");
    if (hasWord(under)) return { value: nameCase(under), how: "labelled" };
    if (col >= 0) continue;
    // "Infiniti Retail Limited Trading as" and under it "CROMA": the second is the name people know.
    const alias = i < 6 ? raw[i].match(/\b(?:t[re]ading a[se]|t\/a|d\/b\/a|doing business as)\b\W*(.*)$/i) : null;
    const brand = alias && tidy(hasWord(alias[1]) ? alias[1] : raw[i + 1] ?? "");
    if (brand && hasWord(brand) && !META.test(brand) && !GENERIC.test(brand)) return { value: nameCase(brand), how: "labelled" };
    if (/^\W*paid to\W*$/i.test(l) && hasWord(raw[i + 1] ?? "")) return { value: nameCase(tidy(raw[i + 1])), how: "labelled" };
    // "PURCHASE BILL", "To: Krishna Stores", "From: Emami Limited": a bill passed from one shop to another.
    const from = i < 8 && raw.slice(0, 8).some((x) => /^\W*to\s*:/i.test(x)) && raw.slice(0, 8).some((x) => /^\W*(?:(?:purchase|sales?|tax|cash|credit)\s*)?(?:bill|invoice)\W*$/i.test(x)) ? raw[i].match(/^\W*(?:from|supplier|vendor)\s*:\s*(\p{L}.{2,})$/iu) : null;
    if (from) return { value: nameCase(tidy(from[1].split(/\s{2,}/)[0])), how: "labelled" };
    const m = l.match(/(?:sold by|seller|merchant|billed by|^\W*(?:restaurant|store|shop|hotel|hospital|pharmacy)(?: name)?)\s*[:\-]\s*(?=\p{L})(.+)/iu);
    if (m && /[a-z]{3}/i.test(m[1])) return { value: nameCase(tidy(m[1])), how: "labelled" };
  }
  // "Techno World   INVOICE": what stands to the right is another column.
  const column = (l: string, i = Math.max(0, l.split(/\s{2,}/).findIndex(hasWord))) => l.split(/\s{2,}/)[i] ?? "";
  // "SWC  ENTERPRISE  SDN BHD" is one name in wide print, not three columns.
  const close = (l: string) => ((LEGAL.test(l) || (COMPANY.test(l) && l === l.toUpperCase() && !/invoice/i.test(l))) && !META.test(l) && !/\s{3,}/.test(l) ? l.replace(/\s+/g, " ") : l);
  // Where columns stand four spaces apart, two spaces between words are only loose print: "माऊली किराणा  दुकान".
  const wide = raw.filter((l) => /\S {4,}\S/.test(l)).length > 2;
  const loose = (l: string) => (wide && /^[\p{L}\p{M}.&' ]+$/u.test(l) && !/ {3}/.test(l) ? l.replace(/ {2}/g, " ") : l);
  const top: { l: string; own: string }[] = [];
  let buyer = false;
  for (let i = 0; i < Math.min(lines.length, 14) && top.length < 8; i++) {
    const [line, mine] = [lines[i], raw[i]].map((x) => close(loose(x).replace(/\s*\b(?:tax\s+|t?ax\s+)(?:invoice|receipt)\b.*$/i, "")));
    if (!line.trim()) continue;
    if (NUMBERS_BELOW.test(lines[i + 1] ?? "")) continue; // a thing, with its numbers under it
    if (TABLE_TOP.test(line)) break; // from here on it is the things that were bought
    const l = (hasWord(column(line)) ? column(line) : line).replace(REG_NO, ""), own = (hasWord(column(line)) ? column(mine) : mine).replace(REG_NO, "");
    const skip = buyer || BUYER.test(own) || BUYER.test(l);
    buyer = BUYER.test(own) && !/御中|様|귀하/.test(own) && !/[:：]\s*\p{L}{3}/u.test(own); // a bare "Bill to": the name stands below it
    if (skip) continue;
    // "POPULAR BOOK" and "CO. (M) SDN BHD" on the next line are one name.
    const before = top.at(-1);
    if (before && hasWord(before.own) && !LEGAL.test(before.own) && !notName(before.l, before.own) && (GOES_ON.test(own) || /&\s*$/.test(before.own) || (/\([^)]*$/.test(before.own) && LEGAL.test(own)))) Object.assign(before, { l: `${before.l} ${l}`, own: `${before.own} ${own}` });
    else top.push({ l, own });
  }
  // The seller stands above its own address and the numbers of the bill. A company further down is often the buyer.
  const names = top.filter(({ l, own }) => !notName(l, own));
  const firstName = top.indexOf(names[0]);
  const end = top.findIndex(({ l }, i) => i > firstName && (META.test(l) || GSTIN.test(l) || ADDRESS.test(l)));
  const head = names.filter((n) => end < 0 || top.indexOf(n) < end);
  // In Japan the buyer comes first, marked 御中, and the seller further down, so there the whole page counts.
  const abroad = raw.flatMap((l) => l.split(/\s{2,}/)).find((l) => EAST.test(l) && !BUYER.test(l) && !/口座|銀行|[:：]/.test(l) && l.length < 40);
  const legal = head.find(({ l, own }) => LEGAL.test(l) || LEGAL.test(own)) ?? (abroad ? { l: abroad, own: abroad } : undefined) ?? head.find(({ l, own }) => (COMPANY.test(l) && !/bazaa?r\s*,/i.test(l)) || COMPANY_ABROAD.test(own));
  // "Harvey Norman" above "Elitetrax Marketing Sdn Bhd": a name that comes back further down is the one people know.
  const word = head[0]?.own.match(/^\W*(\p{L}{3,})/u)?.[1];
  const known = legal && head[0] !== legal && word && !new RegExp(`^\\W*${word}`, "i").test(legal.own) && raw.filter((l) => l !== legal.own && new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "u").test(l)).length > 1;
  // On a bill in another script, a line in Latin letters above the name is mostly a misread logo.
  const local = raw.join("").match(OTHER_LETTERS) ?.length ?? 0;
  const inOwn = local > 30 ? names.find(({ own }) => (own.match(OTHER_LETTERS)?.length ?? 0) > 2) : undefined;
  // "H&M" and "MR.D.I.Y" are too short to pass as words, but nothing else looks like them.
  const initials = tidy(top.find(({ own }) => !GENERIC.test(tidy(own)))?.own ?? "");
  if (/^(?:\p{Lu}{1,2}\s?&\s?\p{Lu}{1,2}|(?:\p{Lu}{1,3}\.){2,}\p{Lu}{0,3}\.?)$/u.test(initials)) return { value: initials, how: "guess" };
  for (const { own } of [...(legal && !known ? [legal] : []), ...(inOwn ? [inOwn] : []), ...names]) {
    const name = respace(tidy(cleanName(own)), raw.slice(0, 8)).replace(/गुस्ता/g, "गुप्ता"); // cameras mix up these two, and only one is a name
    if (hasWord(name)) return { value: nameCase(name), how: "guess" };
  }
  return { value: "", how: "missing" };
}

/** Looks at the candidates and at what the rules chose. Returns another choice, or nothing to keep theirs. */
export type TotalModel = (choices: Choice[], rule: { total: number; sure: boolean }) => { total: number; sure: boolean } | undefined;

/** "Family Restaurant" under the name says what it is, not what it is called. "Indian Oil" is the brand above the pump's name. */
const KIND_OF_PLACE = /^\W*(?:(?:a|an|the|family|pure|100%|veg|vegetarian|non|multi|cuisine|fine|dining|ac|and|bar|[&-])[\s-]*)+restaurant\W*$|^\W*(?:indian ?oil|bharat petroleum|hindustan petroleum|hp|bp|bpcl|hpcl|iocl)\W*$/i;
const COMPANY_ABROAD = /\b(s\.?a\.?r\.?l|s\.?r\.?l|s\.?p\.?a|s\.a\.s?|ltda|sp\. z o\.o|a\.s|oy|ab|b\.v)\b\.?|株式会社|有限公司|주식회사|\(주\)/i;
const STREET = /stra(ss|ß|l)e\b|str\.\s*\d|\b(rue|calle|plaza|piazza|avenida|avda)\b|^\d{5}\s+\p{L}|[都道府県].{0,8}[市区町]|[省市].{1,8}[路街]/iu;
const COMPANY = /\b(fuels?|filling station|petrol pump|pvt|ltd|llp|sdn|bhd|inc|gmbh|enterprises?|traders?|trading|stores?|mart|supermarket|restaurant|electronics|pharmacy|medicals|jewell?ers|hardware|bakery|bazaar|markt|drogerie|apotheke|supermercado|mercado|farmacia|restaurante|ristorante|trattoria|boulangerie|pharmacie)\b/i;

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
const nameCase = (s: string): string => s === "ZARAHOME" ? "Zara Home" : (s === s.toUpperCase() && s.includes(" ") ? s.toLowerCase().replace(/(^|[\s.&(/-])[a-z]/g, (c) => c.toUpperCase()) : s);
const WIDE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; // one of these letters says as much as several of ours
const hasWord = (s: string) => /[\p{L}\p{M}]{3,}/u.test(s) || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2,}/.test(s);
/** The same, with short names that are real: "7UP 2L", "AC Service". */
const isName = (s: string) => hasWord(s) || /^\W*(?:7 ?UP|3M|TV|AC)(?!\p{L})/u.test(s);
const COLUMNS = /\b(total|prix|price|qty|rate|amount|mrp|tva)\b/i;
const tidy = (s: string) => s.replace(/\s{2,}.*/, "").replace(/^[^\p{L}\p{M}\d]+|[^\p{L}\p{M}\d.)&]+$/gu, "").trim();

function parseItem(raw: string, hasHsn: boolean, decimals: boolean, rateFirst = false): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const line = raw.replace(/^\s*\d{1,3}[.)]?(?:\s+(?!x[\s₹\d])(?=\p{L})|\s{2,}(?=\d+%?\S*\p{L}))/iu, "").replace(/[|]/g, " ")
    .replace(/\s%\d{1,2}(?=\s)/, " ") // the tax rate, printed before the price in Turkey
    .replace(/(\d\.\d{2})\s*[A-Z*&]{1,2}\s*$/i, "$1").trim(); // a tax code after the price: "17.99 V"
  // Everything after the last word is numbers: "Cotton shirt  6205  2  899.00  1,798.00"
  const bare = line.match(/^((?:\d{1,3}\.\d{3}\s*kg\s)?[\d\s.,x×@*₹]+)$/i); // the name is on the line above: "2 x 68.00  136.00"
  const m = bare ? ["", "", line] : line.match(/^(.*?[\p{L}\p{M})\]"'][^\s]*)\s+((?:[x×@*]\s*)?(?:₹|rs\.?\s?)?-?\d[\d,.\s%₹x×@*]*(?:(?:nos?|pcs?|kgs?|gms?|ltrs?|units?|pack|stk?|szt|uds?|шт|кг|个|個|コ|点|개|件|ชิ้น)\.?\s*[\d,.\s%₹x×@*]*)?)$/iu);
  if (!m) return null;
  let [, name, tail] = m;
  // "Atta 5kg  1  265  265": a size stuck to its unit belongs to the name, not the numbers.
  const size = tail.match(/^\d+(?:\.\d+)?(?:kgs?|gms?|ltrs?|pcs?)\b\s*/i);
  if (size && amounts(tail.slice(size[0].length)).length) {
    name += ` ${size[0].trim()}`;
    tail = tail.slice(size[0].length);
  }
  if (/^\d+(?:\.\d+)?\s*(?:kgs?|gms?|g|ml|l|ltrs?|pcs?|pack)$/i.test(tail.trim())) return null; // "Basmati rice 5kg" is only a name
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
    let found = nums.length === 2 && nums[0] === total; // the same amount twice is one piece
    for (let i = 0; i < nums.length - 1 && !found; i++)
      for (let j = 0; j < nums.length - 1 && !found; j++) {
        if (i === j || nums[i] <= 0 || nums[i] > 1000_00) continue;
        if (close(nums[i], nums[j])) {
          [qty, unitPrice, found] = [nums[i] / 100, nums[j], true];
        }
      }
    // "4,400  1  4,400" under "Rate Qty Amount": the smaller is the quantity. Bricks are the other way: "500  8  4,000".
    if (found && (rateFirst || unitPrice === 100) && qty >= 100 && unitPrice < 100_00 && unitPrice % 100 === 0 && unitPrice > 0 && !DECIMAL.test(tail)) [qty, unitPrice] = [unitPrice / 100, qty * 100];
    // "TAPE @ 2.50    12    30.00": what has paise is the price.
    else if (found && !Number.isInteger(qty) && unitPrice % 100 === 0 && unitPrice >= 100 && new RegExp(`(?:^|\\s)${qty.toFixed(2).replace(".", "\\.")}(?:\\s|$)`).test(tail) && !/kg|gm|ltr/i.test(tail)) [qty, unitPrice] = [unitPrice / 100, Math.round(qty * 100)];
    // "2  900.00": a quantity and an amount, no unit price printed
    if (!found && nums.length === 2 && nums[0] <= 100_00 && nums[0] % 100 === 0 && nums[0] > 0) {
      [qty, unitPrice, found] = [nums[0] / 100, Math.round(total / (nums[0] / 100)), true];
    }
    // "0.375 kg  20.00  7.50": weights have three decimals, which amounts do not.
    const weight = Number(tail.match(/(?:^|\s)(\d{1,3}\.\d{3})(?!\d)/)?.[1] ?? 0);
    const rate = weight ? nums.find((p) => Math.abs(weight * p - total) <= 1) : undefined;
    if (rate) [qty, unitPrice, found] = [weight, rate, true];
    // "899.00  89.90  809.10": a price, money off, and what is left. Also where the till rounds the last one.
    const left = nums[0] - (nums[1] ?? 0);
    if (!found && nums.length === 3 && nums[1] > 0 && left > 0 && Math.abs(left - total) <= (total % 100 ? 2 : 99)) [unitPrice, found] = [nums[0], true];
    // "2  80.00  10.00  150.00": the third number is money off this row.
    for (let i = 0; i < nums.length - 2 && !found; i++) for (let j = i + 1; j < nums.length - 1 && !found; j++) {
      const off = (nums[i] / 100) * nums[j] - total;
      if (nums[i] > 0 && nums[i] <= 1000_00 && nums[i] % 100 === 0 && off > 0 && nums.some((n, k) => k !== i && k !== j && k < nums.length - 1 && Math.abs(n - off) <= (total % 100 ? 1 : 99))) [qty, unitPrice, found] = [nums[i] / 100, nums[j], true];
    }
    // "2  350.00  10  630.00": the third number is the percentage taken off.
    for (let i = 0; i < nums.length - 3 + 1 && !found; i++) {
      const [q, p, off] = [nums[i] / 100, nums[i + 1], nums[i + 2] / 100];
      if (i + 2 < nums.length - 1 && Number.isInteger(q) && q > 0 && off > 0 && off < 100 && Math.abs(q * p * (1 - off / 100) - total) <= 2) [qty, unitPrice, found] = [q, p, true];
    }
    if (!found && nums.at(-2) === total) found = true; // the same amount twice is one piece
    // "325.00  650.00  10.00  65.00  585.00", with no quantity to be read: a value, less one number or plus one, is the
    // last amount wherever the two stand. The price before the value then tells how many there were.
    for (let v = 0; v < nums.length - 2 && !found; v++) for (let g = v + 1; g < nums.length - 1 && !found; g++) {
      const [value, gap] = [nums[v], nums[g]];
      if (gap <= 0 || gap >= value || ![value - gap, value + gap, value + 2 * gap].some((n) => Math.abs(n - total) <= 2)) continue;
      const each = nums.slice(0, v).findLast((n) => n >= 100 && value % n === 0 && value / n <= 100) ?? value;
      [qty, unitPrice, found] = [value / each, each, true];
    }
    check = !found;
  }
  if (bare && (check || nums.length < 2 || !(DECIMAL.test(line) || nums.length > 3 || /\d\s?[x×]\s?₹?\s?\d/i.test(line)))) return null;
  const unit = tail.match(/\b(kg|gm|ltr|pack)/i)?.[1].toLowerCase() ?? "";
  return { description: tidy(name), qty, unit, unitPrice, total, serial: "", warrantyMonths: 0, check };
}

const EXPIRY = /^\(?(?:0?[1-9]|1[0-2])[/-](?:20)?\d{2}\)?$|^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-/']?(?:20)?\d{2}$/i, PACK = /^\d{1,4}\s?[*xX×]\s?\d{1,4}\w*$|^\d{1,4}\s?'?S$|^\d{1,4}(?:ML|GM|MG|KG|G|L|LTR|TAB|CAP|STR|PCS?|NOS?)$/i;
const CODE = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9/-]{4,}$|^\d{4,}$/i; // a batch, an HSN code

/**
 * A row of a medical store or a wholesaler: "10  CAFIPAR TAB  5.00  3004  UNISO 1*10  05/24  210610576  17.30  12.36  123.60
 * 117.42  12  7.05  131.52". Batch, expiry, pack and HSN are set aside, and then the three numbers are looked for of
 * which one times the other is the third. Discount and tax printed on the row lead from there to what the row costs.
 */
function denseRow(raw: string, header: string): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  // "10+1" is ten and one free, "120.712.0" are two numbers that ran together, "30049079TELMIRIDE" a code and a name.
  const cells = raw.replace(/\|/g, "  ").replace(/(?<![\d.])(\d{1,4})\s?\+\s?\d{1,3}(?![\d.])/g, " $1 ").replace(/(\d\.\d{2})(?=\d{1,2}\.\d)/g, "$1  ").replace(/(?<=\s|^)(\d{8}|\d{4})(?=[A-Z]{3})/g, "$1  ").replace(/(?<=\s|^)(\d{1,4})-(?=\s)/g, "$1").trim().split(/\s{2,}/).map((c) => c.trim()).filter(Boolean);
  const words = cells.flatMap((c) => c.split(/\s+/));
  if (!/\b(?:batch|exp|expiry|expdt|pack|packing)/i.test(header) || !words.some((w) => EXPIRY.test(w) || PACK.test(w)) || !words.some((w) => CODE.test(w))) return null;
  const named = cells.map((c) => c.split(/\s+/).filter((w, i, all) => !EXPIRY.test(w) && !(i > 0 && PACK.test(w) && !/^\d+(?:mg|ml|gm?)$/i.test(w)) && !/^\d{4,}$/.test(w) && !(all.length === 1 && CODE.test(w))).join(" "));
  const letters = (c: string) => c.match(/\p{L}/gu)?.length ?? 0;
  const name = named.reduce((a, b) => (letters(b) > letters(a) ? b : a), "");
  if (letters(name) < 3 || !isName(name)) return null;
  const nums = words.filter((w) => !EXPIRY.test(w) && /^[₹]?\d[\d,]*(?:\.\d{1,4})?%?$/.test(w)).map((w) => ({ n: Number(w.replace(/[₹,%]/g, "")), point: w.includes(".") }));
  const priced = nums.filter((x) => x.point && x.n > 0), rates = [0, ...nums.map((x) => x.n).filter((n) => n > 0 && n <= 50)];
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.06, b * 0.0006);
  const shown = (n: number) => priced.some((x) => near(x.n, n));
  let best: { qty: number; price: number; total: number; score: number } | null = null;
  for (const [i, q] of [...nums, { n: 1, point: true }].entries()) { // the last: one piece, with its quantity misread
    if (!(q.n > 0 && q.n <= 10_000) || q.n % 1) continue;
    for (const p of priced) {
      if (p === q) continue;
      const gross = q.n * p.n, others = priced.filter((x) => x !== p && x !== q);
      const direct = others.some((x) => near(x.n, gross));
      for (const off of rates) {
        const net = gross * (1 - off / 100);
        if (!direct && !(off && others.some((x) => near(x.n, net)))) continue;
        for (const tax of [0, 5, 12, 18, 28]) {
          const end = net * (1 + tax / 100);
          if ((off || tax) && !others.some((x) => near(x.n, end))) continue;
          if (tax && !nums.some((x) => x.n === tax || x.n * 2 === tax)) continue;
          // The more of the row it explains, the better. Of two that explain the same, the quantity stands further left.
          const score = (direct ? 2 : 0) + (off ? 1 : 0) + (tax ? 1 : 0) + (off && tax && shown(net) ? 1 : 0) + (q.point ? -1 : 0) - i * 0.01;
          if (!best || score > best.score) best = { qty: q.n, price: p.n, total: end, score };
        }
      }
    }
  }
  if (!best) return null;
  const total = priced.map((x) => x.n).reduce((a, b) => (Math.abs(b - best!.total) < Math.abs(a - best!.total) ? b : a));
  return { description: tidy(name.replace(/^\d{1,3}[.)]?\s+(?=\p{L}{2})/u, "")), qty: best.qty, unit: "", unitPrice: Math.round(best.price * 100), total: Math.round(total * 100), serial: "", warrantyMonths: 0, check: false };
}

/**
 * The sum behind a row, in whatever order the columns stand and whatever they are called: quantity x price, less a
 * discount, plus tax, is the last number. Taken only when it explains every number on the row.
 */
function solveRow(raw: string, hasHsn: boolean, qtyFirst: boolean, rateFirst: boolean): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const cells = raw.trim().split(/\s{2,}|\s*[|]\s*/).filter(Boolean);
  const at = cells.findIndex((c) => isName(c) && !new RegExp(`^\\W*[\\d.,]*\\s*(?:${UNIT})\\W*$`, "i").test(c));
  if (at < 0 || at > 2) return null;
  const rest = cells.slice(at + 1).join(" ").replace(/₹|\brs\.?/gi, " ");
  const unit = rest.match(new RegExp(`\\d\\s*(${UNIT})(?=\\W|$)`, "i"))?.[1].toLowerCase() ?? "";
  const words = rest.replace(new RegExp(`(\\d)\\s*(?:${UNIT})(?=\\W|$)`, "gi"), "$1 ").split(/[\s%]+/).filter(Boolean);
  if (words.some((w) => !/^-?\d[\d,]*(?:\.\d{1,3})?$/.test(w))) return null;
  if (hasHsn && /^\d{4,8}$/.test(words[0] ?? "")) words.shift();
  const nums = words.map((w) => Math.abs(Math.round(Number(w.replace(/,/g, "")) * 100))), whole = words.map((w) => !w.includes("."));
  const total = nums.at(-1)!, rows = nums.slice(0, -1);
  if (rows.length < 2 || rows.length > 11 || !(total > 0)) return null;
  const same = (a: number, b: number, by = 2) => Math.abs(a - b) <= by;
  // The till may round the last amount to whole rupees while the others have paise.
  const slack = total % 100 === 0 && rows.some((n) => n % 100) ? 99 : 3;
  let best: { qty: number; price: number; tax: number; cost: number } | null = null;
  for (const [p, price] of rows.entries()) {
    if (!(price > 0)) continue;
    // The quantity is on the row, or it is one, or it was not read and the value next to the price tells it.
    const counts = [...rows.map((n, i) => ({ q: n / 100, i })).filter(({ q, i }) => i !== p && q > 0 && q <= 10_000), { q: 1, i: -1 }, ...rows.filter((v) => v > price && v % price === 0 && v / price <= 100).map((v) => ({ q: v / price, i: -2 }))];
    for (const { q, i } of counts) {
      const value = Math.round(q * price);
      if (i === -2 && !rows.includes(value)) continue;
      const offs = [{ off: 0, rate: 0 }, ...rows.filter((n) => n > 0 && n < value).map((n) => ({ off: n, rate: Math.round((n / value) * 10_000) })), ...rows.filter((n) => n > 0 && n < 100_00).map((n) => ({ off: Math.round((value * n) / 10_000), rate: n }))];
      for (const { off, rate } of offs) {
        const base = value - off, tax = total - base;
        if (tax < -slack) continue;
        const taxed = tax > slack;
        const known = [value, base, price, total, off, rate, 0];
        let shown = !taxed;
        if (taxed) {
          const halves = rows.filter((n) => same(n * 2, tax, 3)).length > 0, one = rows.some((n) => same(n, tax));
          const percent = Math.round((tax / base) * 10_000);
          shown = halves || one || rows.some((n) => same(n, percent, 5) || same(n * 2, percent, 5));
          for (const n of rows) if (same(n, tax) || same(n * 2, tax, 3) || same(n, percent, 5) || same(n * 2, percent, 5)) known.push(n);
        }
        if (!shown) continue;
        // Nothing may be left over, and a quantity read as anything but a count needs a unit.
        if (rows.some((n, k) => k !== i && k !== p && !known.some((x) => same(n, x)))) continue;
        if (i >= 0 && !whole[i] && !unit && !(q % 1 === 0 && !whole.some(Boolean)) && !/\.\d{3}$/.test(words[i])) continue;
        const cost = (q > 999 && q * 100 > price ? 3 : 0) /* "3,900  1  3,900" is one of 3,900 */ + (i === -2 ? 2 : i === -1 ? 1.5 : 0) + (off ? 0.5 : 0) + (taxed ? 0.5 : 0) + (i >= 0 && !whole[i] && !unit ? 1.6 : 0) + (i >= 0 && whole[p] && !whole[i] ? 3 : 0) + (i >= 0 && ((qtyFirst && p < i) || (rateFirst && i < p)) ? 1 : 0) + Math.max(i, 0) * 0.02 + p * 0.01;
        if (!best || cost < best.cost) best = { qty: q, price, tax: taxed ? tax : 0, cost };
      }
    }
  }
  if (!best) return null;
  return { description: tidy(cells[at].replace(/^\W*\d{1,3}\W*\s+(?=\p{L})/u, "")), qty: best.qty, unit, unitPrice: best.price, total, ...(best.tax && { tax: best.tax }), serial: "", warrantyMonths: 0, check: false };
}

const UNIT = "nos?|pcs?|pieces?|pkts?|packets?|packs?|box(?:es)?|sets?|pairs?|doz(?:en)?|kgs?|gms?|ltrs?|mtrs?|mts?|rolls?|bags?|btls?|bottles?|strips?|units?|reams?|ctns?|cans?|hrs?|sq\\.?ft|each|ea";
const COUNT = new RegExp(`^(\\d+(?:\\.\\d{1,3})?)(${UNIT})?\\.?$`, "i");
const RATES = [3, 5, 12, 18, 28, 40];

/** "Hair  Spa    1  900.00" under "Service  Qty  Amount": words that stand before the first number are one name. */
function joinName(l: string, header: string): string {
  const heads = header.trim().split(/\s{2,}/), at = heads.findIndex((h) => HEADER.test(h) || /service|treatment/i.test(h));
  if (at < 0 || !/^\W*(?:qty|quantity|nos?|rate|price|mrp|amt|amount|total)\b/i.test(heads[at + 1] ?? "")) return l;
  const unit = new RegExp(`^(?:${UNIT})\\W*$`, "i");
  return l.replace(/^((?:\W*\d{1,3}\W*\s+)?[\p{L}\p{M}][\p{L}\p{M}.&' -]*?) {2,3}([\p{L}\p{M}]{3,})(?=\s|$)/u, (all, a: string, b: string) => (unit.test(b) ? all : `${a} ${b}`));
}

/**
 * A row of a tax invoice: serial, name, HSN, quantity, unit, rate, taxable value, tax and total, in any number
 * of columns. Works out which number is which from the sums a true row must satisfy: quantity x rate = value,
 * and value + tax = total. A point the camera lost ("52000" for 520.00) is put back only when the sums then fit.
 */
function tableRow(raw: string, hasHsn: boolean, decimals: boolean, qtyFirst = false, rateFirst = false): Omit<ExtractedItem, "kind" | "categoryId"> | null {
  const cells = raw.split(/\s{2,}|\s*[|[\]{}]\s*/).map((c) => c.trim()).filter(Boolean);
  const at = cells.findIndex((c) => (/\p{L}{3}/u.test(c) || isName(c)) && !new RegExp(`^\\W*[\\d.]*\\s*(?:${UNIT})\\W*$`, "i").test(c));
  if (at < 0 || at > 2) return null;
  let name = cells[at].replace(/^\W*\d{1,3}\W*\s+(?=\p{L})/u, "");
  let rest = cells.slice(at + 1).join(" ");
  // One space only between the columns: "Cotton Shirt 6205 2 Nos 450.00 900.00"
  const glued = name.match(new RegExp(`^(.*?\\p{L}\\S*)\\s+((?:${hasHsn ? "\\d{4,8}" : "\\d+(?:\\.\\d+)?"})(?:\\s.*)?)$`, "iu"));
  if (glued && (hasHsn || !rest)) [name, rest] = [glued[1], `${glued[2]} ${rest}`];
  type Num = { n: number; cost: number };
  const cols: { n: number; options: Num[]; whole: boolean; unit: string }[] = [];
  const rates: number[] = [];
  for (const word of rest.split(/\s+/)) {
    const w = word.replace(/^[^\d.]*(?:rs\.?|₹)?|[^\p{L}\d%]+$/giu, "");
    if (/^\d+(?:\.\d+)?%$/.test(w)) rates.push(parseFloat(w));
    else if (new RegExp(`^(?:${UNIT})$`, "i").test(word.replace(/\W+$/, "")) && cols.length) cols.at(-1)!.unit ||= word.replace(/\W+$/, "");
    else {
      const count = w.match(COUNT);
      const plain = w.replace(/,/g, "").replace(/\.(?=\d{3}\.)/g, ""); // "3.540.00" is 3,540.00
      const n = Number(count ? count[1] : plain);
      if (!w || !/^\d/.test(w) || Number.isNaN(n) || (!count && !/^\d+(?:\.\d{1,2})?$/.test(plain))) continue; // "1g," or "wo": a scrap
      const whole = !plain.includes(".");
      // Three decimals is a weight, never money. And where the bill prints paise, "240" is more likely 2.40.
      const lost = decimals && whole && /^\d{3,}$/.test(plain);
      const options = /\.\d{3}$/.test(plain) ? [] : [{ n: Math.round(n * 100), cost: lost ? 0.4 : 0 }, ...(lost ? [{ n, cost: 0 }] : [])];
      cols.push({ n, options, whole, unit: count?.[2] ?? "" });
    }
  }
  if (cols.length < 3) return null;
  const first = hasHsn && cols[0].whole && cols[0].n >= 1000 && !cols[0].unit ? 1 : 0;
  const same = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, b * 0.0002);
  const last = cols.length - 1;
  /** Is what lies between these two amounts printed on the row, as an amount or as a percentage? */
  const explained = (gap: number, of: number, from: number, to: number) => {
    const between = cols.slice(from + 1, to).flatMap((c) => c.options.map((o) => o.n));
    if (between.some((n) => Math.abs(n - gap) <= 2 || Math.abs(n * 2 - gap) <= 3)) return 0; // CGST and SGST are two equal halves
    return [...rates, ...rates.map((r) => r * 2), ...(from + 1 < to ? RATES : [])].some((r) => Math.abs((of * r) / 100 - gap) <= 2) ? 0.3 : -1;
  };
  let best: { qty: number; price: number; total: number; tax: number; unit: string; cost: number } | null = null;
  const offer = (qty: number, price: number, total: number, tax: number, unit: string, cost: number) => {
    if (price > 0 && total > 0 && (!best || cost < best.cost)) best = { qty, price, total, tax, unit, cost };
  };
  for (let q = first; q < last; q++) {
    const qty = cols[q].n;
    if (!(qty > 0) || qty > 10_000) continue;
    const start = (cols[q].whole || cols[q].unit ? 0 : 0.6) + (q - first) * 0.05;
    for (let v = first; v <= last; v++) for (const value of cols[v].options) {
      if (v === q) continue;
      // Where the row ends up: the value itself, or the value less a discount, or with tax on top.
      const ends: { total: number; tax: number; cost: number }[] = [];
      for (const end of cols[last].options) {
        if (v === last) { if (end === value) ends.push({ total: end.n, tax: 0, cost: 0 }); continue; }
        const reach = (net: number, from: number, cost: number) => {
          if (same(net, end.n)) ends.push({ total: end.n, tax: 0, cost: cost + end.cost });
          else if (end.n > net) { const e = explained(end.n - net, net, from, last); if (e >= 0) ends.push({ total: end.n, tax: end.n - net, cost: cost + end.cost + e }); }
        };
        reach(value.n, v, 0);
        const off = (gap: number, to: number) => { const e = explained(gap, value.n, -1, to); return e < 0 ? -1 : e + 0.5; };
        if (end.n < value.n) { const e = off(value.n - end.n, last); if (e >= 0) ends.push({ total: end.n, tax: 0, cost: end.cost + e }); }
        for (let m = v + 1; m < last; m++) for (const net of cols[m].options) if (net.n < value.n) { const e = off(value.n - net.n, m); if (e >= 0) reach(net.n, m, net.cost + e); }
      }
      if (!ends.length) continue;
      const e = ends.reduce((a, b) => (b.cost < a.cost ? b : a));
      for (let p = first; p <= last; p++) if (p !== q && p !== v && p < v) for (const price of cols[p].options)
        if (Math.abs(qty * price.n - value.n) <= Math.max(1, qty * 0.5)) offer(qty, price.n, e.total, e.tax, cols[q].unit, start + (!cols[q].whole && !cols[q].unit && price.n === 100 ? 1 : 0) + value.cost + price.cost + e.cost + (qtyFirst && p < q ? 1 : 0) + (rateFirst && q < p ? 1 : 0) + ((rateFirst || cols[p].n === 1) && qty >= 100 && cols[p].whole && cols[p].n < 100 ? 0.5 : 0));
      // The rate was misread, but value, tax and total prove each other, so the rate follows from them.
      if (cols[q].unit && e.tax > 0 && q < v - 1 && Number.isInteger(value.n / qty)) offer(qty, value.n / qty, e.total, e.tax, cols[q].unit, 3 + start + value.cost + e.cost);
    }
  }
  // Some bills leave the value out: 5 x 1,240.00, less 124.00, plus 303.80 tax, is 6,379.80.
  for (let q = first; !best && q < last - 1; q++) for (let p = first; p < last; p++) for (const price of cols[p].options) for (const end of cols[last].options) {
    const value = cols[q].n * price.n;
    if (p === q || !(value > 0) || cols[q].n > 10_000) continue;
    const others = cols.flatMap((c, i) => (i === p || i === q || i === last ? [] : c.options.map((o) => ({ n: o.n, i }))));
    for (const off of [{ n: 0, i: -1 }, ...others]) for (const on of [{ n: 0, i: -2 }, ...others])
      if (off.i !== on.i && off.n < value && Math.abs(value - off.n + on.n - end.n) <= 2) offer(cols[q].n, price.n, end.n, on.n, cols[q].unit, (cols[q].whole ? 0 : 0.6) + price.cost + end.cost + (off.n ? 0.2 : 0) + (on.n ? 0.2 : 0) + q * 0.05 + ((rateFirst && q < p) || (qtyFirst && p < q) ? 1 : 0));
  }
  if (!best) return null;
  const row = best as { qty: number; price: number; total: number; tax: number; unit: string };
  // "1    1486.00": the one printed with paise is the price, whichever way the sum was found.
  const asPrice = cols.find((c) => c.n === row.qty), asCount = cols.find((c) => c.n * 100 === row.price);
  if (!row.unit && asPrice && asCount && !asPrice.whole && asCount.whole && (row.qty % 1 === 0 || row.qty >= 100)) [row.qty, row.price] = [row.price / 100, Math.round(row.qty * 100)];
  return { description: tidy(name), qty: row.qty, unit: row.unit.toLowerCase(), unitPrice: row.price, total: row.total, ...(row.tax && { tax: row.tax }), serial: "", warrantyMonths: 0, check: false };
}

/**
 * Handwritten bills: the names cannot be read, but the numbers prove themselves. Rows where quantity x rate = amount,
 * whose amounts add up to a number printed below them, are the bill. "4 l 196" may be read as "4196", so try the cuts.
 */
function rowsByNumbers(lines: string[], own: string[]): { items: { name: string; qty: number; price: number; total: number }[]; total: number } | null {
  const items: { name: string; qty: number; price: number; total: number }[] = [];
  let sum = 0;
  for (const [at, l] of lines.entries()) {
    if (REFERENCE.test(l) || findDate(l)) continue;
    const n = (l.replace(/\b(?:0?[1-9]|1[0-2])[/-](?:20)?\d{2}\b/g, " ").match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? []).map((x) => Number(x.replace(/,/g, "")));
    if (items.length > 1 && n.some((x) => Math.abs(x - sum) < 0.01)) return { items, total: toPaise(String(sum)) };
    const end = n.at(-1) ?? 0;
    const pairs = n.slice(0, -1).flatMap((a, i, all) => [...all.slice(i + 1).map((b) => [a, b]), ...String(a).split("").slice(1).map((_, k) => [Number(String(a).slice(0, k + 1)), Number(String(a).slice(k + 1))])]);
    const hit = end > 9 && pairs.find(([a, b]) => a > 0 && b > 1 && Math.abs(a * b - end) < 0.01);
    if (!hit) continue;
    // The name is what stands before the numbers, less the serial number.
    const name = (l.includes(PLAIN) ? own[at] : l).replace(/^\s*\d{1,3}[.)]?\s+(?=\D)/, "").split(/\s{2,}\d/)[0].replace(/\s{2,}(?=\S*\d).*/, "").trim();
    const letters = (x: string) => x.match(/\p{L}/gu)?.length ?? 0;
    // Shopping apps print the name on one line and "2 x 28    56" under it.
    const over = lines[at - 1] ?? "";
    const above = letters(l) < 3 && letters(over) > 2 && !META.test(over) && !findDate(over) && !COLUMNS.test(over) && !/\s{2,}|[:%]|\bhsn\b/i.test(over.trim()) && isName(tidy(own[at - 1] ?? "")) ? tidy(over === PLAIN ? own[at - 1] : over) : "";
    items.push({ name: letters(name) > 2 ? name : above, qty: hit[0], price: Math.round(hit[1] * 100), total: Math.round(end * 100) });
    sum += end;
  }
  return null;
}

/** The amount printed after a word, never a number that stands before it: "3. ... after the delivery of goods". */
const amountAfter = (l: string, label: RegExp) => { const at = l.search(label); return at < 0 ? undefined : lastAmount(l.slice(at)); };

/** Invoices print bank details to the left of the totals. Keep only the side that holds the money. */
const MONEY_WORD = /total|\b[csi]?\s?gst(?!in)|\btax|\bvat\b|\bcess\b|discount|round|charges|freight|payable|balance|amount|\b(?:cash|card|upi|paid|advance|refund)\b(?! ?id)/i;
function moneySide(l: string): string {
  const parts = l.split(/(\s{3,})/);
  const at = parts.findIndex((p) => MONEY_WORD.test(p));
  return at > 0 && parts.slice(0, at).some((p) => /\p{L}{3}/u.test(p)) ? parts.slice(at).join("") : l;
}

/**
 * Choose the total by evidence, not by one word. Every line that could be the total votes for its
 * amount, and so do cash minus change, subtotal plus tax, and the sum of the rows.
 */
function pickTotal(lines: string[], decimals: boolean, fromSubtotal: number, fromRows: number, tax: number, dearest = 0): { total: number; sure: boolean } {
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
    // Not when that is less than a price on the bill: there the till rounds the last amount to whole rupees.
    if (decimals && !DECIMAL.test(l) && n >= 100_00 && n / 100 >= dearest * 0.7) {
      vote(n, points * 0.4, kind, at);
      vote(Math.round(n / 100), points * 0.7, kind, at);
    } else vote(n, points, kind, at);
    // "Total  1549.00  154.90  1394.00": the numbers on the line lead to the last one.
    const all = amounts(l), before = all.slice(0, -1).filter((a) => a > 0);
    if (total && all.length > 2 && before.some((a, i) => before.some((b, j) => i < j && b < a && [a - b, a + b, a + 2 * b].some((x) => Math.abs(x - n) <= 100)))) vote(n, 2, "line", at);
  }
  const support = (n: number, target: number, kind: string, points: number) => target > 0 && Math.abs(n - target) <= (n % 100 ? 5 : 99) && vote(n, points, kind, votes.get(n)!.at);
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

/** Amounts with a currency beside them. On a ticket or a toll slip it is often only the price that has one. */
function withSign(text: string, language: string, currency: string): Set<number> {
  const plain = joinCents(plainGroups(plainDecimals(spaceOut(text, language)), currency));
  return new Set([...plain.matchAll(/(?:₹|\brs\.?|\binr|[$€£]|\b(?:usd|eur|gbp|aed|cad|aud|rm|sgd|egp|rp|php|zar)\b)\s?:?\s?(\d[\d,]*(?:\.\d{1,2})?)|(?<![\d.,])(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(?:₹|[$€£]|\/-|(?:usd|eur|gbp|aed|inr|rs|egp)\b))/gi)].map((m) => toPaise(m[1] ?? m[2])));
}

/** Every amount on the bill that may be the total, each with its clues for the model in ranker.ts. */
function totalChoices(lines: string[], signed: Set<number>, decimals: boolean, rule: { total: number; sure: boolean }, fromSubtotal: number, fromRows: number, tax: number): Choice[] {
  const found = new Map<number, Set<string>>();
  const seen = new Map<number, number>();
  // "Grand Tota1" and "T0TAL": a digit inside a word is a misread letter.
  const wordsOf = (l = "") => (l.toLowerCase().replace(/(?<=\p{L})[01](?=\p{L}|\W|$)/gu, (d) => (d === "0" ? "o" : "l")).match(/\p{L}[\p{L}\p{M}]+/gu) ?? []).slice(0, 6);
  let paid = 0;
  const changes = new Set<number>();
  const past: number[] = []; // the last amount of each line so far
  const after = new Set<number>(); // amounts that a line about paying follows
  const rounds = lines.filter((l) => /\bround|\brnd\b/i.test(l)).map((l) => Math.abs(lastAmount(l) ?? 0)).filter((n) => n > 0 && n < 100);
  let priced = 0; // the largest amount that is not money handed over
  lines.forEach((l, at) => {
    if (REFERENCE.test(l) || /gstin|tel|phone|fax/i.test(l)) return;
    const all = amounts(l).filter((n) => n > 0);
    const words = wordsOf(l), before = wordsOf(lines[at - 1]);
    const label = SUBTOTAL.test(l) ? "subtotal" : DISCOUNT.test(l) ? "discount" : CHANGE.test(l) ? "change" : NOT_TOTAL.test(l) ? "not" : STRONG_TOTAL.test(l) ? "strong" : TOTAL.test(l) ? "total" : TAX.test(l) ? "tax" : PAID.test(l) ? "paid" : "";
    if (label === "paid") paid = all.at(-1) ?? 0;
    if (label === "change" && all.length) changes.add(paid - all.at(-1)!);
    if (all.length && label !== "paid" && label !== "change" && (!decimals || all.at(-1)! % 100 || DECIMAL.test(l))) priced = Math.max(priced, all.at(-1)!);
    all.forEach((n, i) => {
      const clues = found.get(n) ?? new Set<string>();
      seen.set(n, (seen.get(n) ?? 0) + 1);
      for (const w of words) clues.add(`w:${w}`);
      words.forEach((w, j) => j && clues.add(`b:${words[j - 1]} ${w}`));
      if (!words.length) {
        for (const w of before.slice(-3)) clues.add(`up:${w}`);
        for (const w of wordsOf(lines[at + 1]).slice(0, 2)) clues.add(`down:${w}`);
      }
      clues.add(`label:${label || (words.length ? "none" : "alone")}`);
      clues.add(i === all.length - 1 ? "last on its line" : "not last on its line");
      if (!i) clues.add("first on its line"); // "Total ¥522,629   12-3 Minami Street"
      if (all.length > 2) clues.add("a row of numbers");
      clues.add(`place:${Math.min(4, Math.floor((at / lines.length) * 5))}`);
      if (n % 100) clues.add("has paise");
      if (/\b\d{6}\b\W*(?:,\s*india\b.*)?$|\b(?:nagar|road|sector|floor|district|dist|pin ?code|near|opp)\b/i.test(l)) clues.add("on an address");
      if (n >= 10000_00 && n % 100 === 0 && l.includes(String(n / 100))) clues.add("a long number without a comma");
      // "Subtotal 50.00, Service 5.00, Tax 2.50, 57.50": whatever the words, the lines above lead to it.
      if (i === all.length - 1) for (let k = 2; k <= Math.min(5, past.length); k++) {
        const above = past.slice(-k);
        if (Math.abs(above.reduce((a, b) => a + b, 0) - n) <= 2) clues.add("the lines above make it");
        else if (above[0] > n && Math.abs(above[0] - above.slice(1).reduce((a, b) => a + b, 0) - n) <= 2) clues.add("the first above less the others");
      }
      found.set(n, clues);
    });
    if (label === "paid" && all.length) for (const n of past.slice(-2)) if (all.at(-1)! >= n) after.add(n);
    if (all.length) past.push(all.at(-1)!);
  });
  // The rules may have made it out of a damaged number, such as "14 90" or a lost point.
  if (rule.total > 0 && !found.has(rule.total)) found.set(rule.total, new Set(["mended"]));
  const bySize = [...found.keys()].sort((a, b) => b - a);
  const near = (a: number, b: number) => b > 0 && Math.abs(a - b) <= 5;
  return [...found].map(([value, clues]) => {
    if (value === rule.total) clues.add(rule.sure ? "the rules are sure" : "the rules think so");
    if (near(value, fromSubtotal)) clues.add("subtotal and tax");
    if (near(value, fromRows)) clues.add("sum of the rows");
    else if (near(value, fromRows + tax) && tax) clues.add("rows and tax");
    if (changes.has(value)) clues.add("cash less change");
    if (value === priced) clues.add("the largest price");
    else if (value * 5 < priced) clues.add("far below the largest price");
    // "Total 60.31, Rounding -0.01, Total 60.30": what is paid is the round one.
    if (rounds.some((n) => found.has(value - n) || found.has(value + n))) clues.add(value % 5 === 0 ? "after rounding" : "before rounding");
    if (signed.has(value)) clues.add(signed.size === 1 ? "the only one with a currency sign" : "with a currency sign");
    else if (signed.size) clues.add("others have a currency sign");
    // Two clues together can say more than each alone: a "total" that is also the largest price.
    const labels = [...clues].filter((c) => c.startsWith("label:"));
    for (const other of ["the largest price", "the lines above make it", "sum of the rows", "size:1", "size:2", "size:small", "first on its line", "last on its line", "not last on its line", `times:${Math.min(4, seen.get(value) ?? 0)}`])
      if (clues.has(other)) for (const l of labels) clues.add(`${l} & ${other}`);
    if (after.has(value)) clues.add("handed over or paid just after");
    const rank = bySize.indexOf(value);
    clues.add(rank < 3 ? `size:${rank + 1}` : "size:small");
    clues.add(`times:${Math.min(4, seen.get(value) ?? 0)}`);
    if (decimals && value % 100 === 0) clues.add("round, though others have paise");
    return { value, clues: [...clues] };
  });
}

/** "Total 1 234.50": much of Europe leaves a gap at the thousands. Only safe where a line holds one amount. */
const joinThousands = (l: string, language: string) => (language !== "en" && (STRONG_TOTAL.test(l) || TOTAL.test(l) || PAID.test(l) || SUBTOTAL.test(l)) ? l.replace(/(?<![\d.,])(\d{1,3}(?: \d{3})+\.\d{2})(?!\d)/, (n) => n.replaceAll(" ", "")) : l);

/**
 * A photo can lose the gap between words: "MensPolo T-Shirt". Put it back only when the page does this at least
 * twice, because one such word is mostly a brand: "PlayStation".
 */
function splitJoined(text: string, engine: Extraction["engine"]): string {
  const joined = /(?<!\p{L})(\p{Lu}\p{Ll}{3,})(?=\p{Lu}\p{Ll}{3,}(?!\p{L}))/gu;
  const words = new Set([...text.matchAll(joined)].map((m) => text.slice(m.index).match(/^\p{L}+/u)![0]).filter((w) => !BRANDS.test(w)));
  if (engine !== "ocr" || words.size < 2) return text;
  return text.replace(/(?<!\p{L})\p{L}+/gu, (w) => (words.has(w) ? w.replace(/(\p{Ll})(\p{Lu})/u, "$1 $2") : w));
}
const BRANDS = /^(?:PlayStation|PhonePe|ThinkPad|SmartThings|MasterCard|FreshToHome|LivSpace|WordPress|SilverStone|PowerPoint|GoldStar|LinkedIn|JioMart)$/i;

/** Medicine bills print a batch and an expiry date between the name and the numbers. They are neither quantity nor price. */
const ASIDE = /^\W*(?:batch|lot|exp|expiry|mfg|mfd|sch|pack|rack|size|colou?r)\b/i;
/** "Green Tea 25 bags  1  140.00  140.00": the 25 is part of the name when the numbers after it already make the total. */
function keepSize(line: string): string {
  const m = line.match(/^(.*\p{L}\S*\s\d{1,4})\s+(bags?|pcs|tablets?|tabs?|capsules?|sachets?|sheets?|rolls?|pack)(\s+(\d{1,3})\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2}))\s*$/iu);
  return m && Number(m[4]) * toPaise(m[5]) === toPaise(m[6]) ? `${m[1]} ${m[2]}  ${m[3].trim()}` : line;
}

function withoutBatch(line: string, header: string): string {
  const heads = header.trim().split(/\s{2,}/), cells = line.trim().split(/\s{2,}/);
  return heads.some((h) => ASIDE.test(h)) && heads.length === cells.length ? cells.filter((_, i) => !ASIDE.test(heads[i])).join("    ") : line;
}

/** "AB1015MH1V    Frame    899.00": beside a name in words, the code is not what the thing is called. */
function withoutCode(line: string, header: string): string {
  const cells = line.trim().split(/\s{2,}/), at = /^\W*\d{1,3}\W*$/.test(cells[0]) ? 1 : 0;
  const code = cells[at] ?? "", next = cells[at + 1] ?? "";
  if (!/^(?=.*\p{L})(?=.*\d)[\p{L}\d./_-]{4,}$/u.test(code) || !/\p{L}{3}/u.test(next) || new RegExp(`^\\W*[\\d.]*\\s*(?:${UNIT}|colou?r|black|white|blue|red|green|grey|gray|pink|brown|small|medium|large|free size)\\W*$`, "i").test(next)) return line;
  const looksIt = !/\p{Ll}|\p{L}{4}/u.test(code) && code.replace(/\D/g, "").length >= 3;
  return looksIt || /\b(?:code|sku|article|art\.?\s?no|part\s?no|item\s?(?:no|id))\b/i.test(header) ? cells.filter((_, i) => i !== at).join("    ") : line;
}

/** Words that bills use for themselves. "Total Care Shampoo" and "The Date Factory" have other words beside them. */
const BILL_WORDS = new Set("total totals sub subtotal grand net nett gross final amount amt bill bills billed invoice inv receipt value payable due dues paid pay cash card credit debit upi visa master mastercard rupay amex gpay phonepe paytm wallet cheque tax taxes taxable gst cgst sgst igst utgst cess vat service services discount disc coupon promo concession rebate less round rounded rounding off adj adjustment change balance returned return refund received tender tendered payment item items qty quantity rate price mrp num number nos the and for incl including inclusive excl excluding exclusive inr rupees only sale sales charge charges fee fees delivery shipping handling freight packing packaging platform convenience order date dated time cashier customer name phone mobile mob tel email fssai gstin pan cin address food beverage beverages saving savings saved you your this all before after with without words points loyalty reward redeemed redemption redeem type taxtype taxcode code codes rate summary details advance deposit token table counter terminal batch approval code auth ref reference trans transaction txn merchant bank account our store copy thank thanks visit again welcome please come original duplicate memo voucher period consumer page terms conditions special extra additional flat trade scheme spl cumulative festival member".split(" "));
const ownWords = (s: string) => (s.match(/[\p{L}\p{M}]{3,}/gu) ?? []).filter((w) => !BILL_WORDS.has(w.toLowerCase()) && !/^(?:exc|inc|amoun|tota|disco|roundin)$/i.test(w));
/** Whether a line that holds a word of the bill can still be a thing: "Total Care Shampoo", or only "Thank You Card". */
const isThing = (s: string) => ownWords(s).length > 0 || (/\S\s+(?:cards?|books?|table|box|service)$/i.test(s.replace(/\s[x×]\s?\d+\s*$/i, "").trim()) && !/\b(?:credit|debit|visa|master|rupay|amex|cash|upi|by|your|paid|total|item|token)\b/i.test(s));
/** A word standing where the shop's name or the thing's name was, so that no rule takes it for a label. */
const OWN_LINE = /\b(?:cash|change|tax\w*|[csi]?gst|vat|total|amount|loyalty|points|redeem\w*|redemption|payment|paid|card|upi|tender\w*|balance|round\w*)\b/i;
const PLAIN = "Qwvzq";
/** What a bus, train or flight ticket or a toll slip talks about. Two of these, and it is one. */
const JOURNEY = [/\bpnr\b/i, /\bpassengers?\b|\btravell?ers?\b/i, /\bboarding\b|\bdropping point|\bdeparture\b|\barrival\b/i, /\bseat\s*(?:no|number|type|s\b)/i, /\b(?:train|bus|flight|coach)\s*(?:no|number|name|type|operator)\b/i, /\bredbus\b|\birctc\b|electronic reservation slip/i, /\bjourney\b/i, /\btoll\b/i, /\blane\b|\bbooth\b|\bplaza\b/i, /\bveh(?:icle)?\.?\s*(?:no|class|type|reg)/i];
const CHARGE = /\b(?:fares?|fees?|charges?|insurance|meals?|baggage|tax(?:es)?|[csi]?gst|cess|levy|tolls?|add-?ons?|commissions?|pass|journey|surcharge|donation|protection|assurance|upgrade|tickets?)\b/i;
/** "(inclusive of GST)" says what a price holds. It is not the tax itself. */
const INCLUDED = /\binclu(?:sive|ded|ding|des)\b|\bincl\b/i;
/** Stands for a space inside a name, so that "Dolo 650" cannot be cut into a name and a number. */
const GLUE = "\ue000";
const glue = (s: string) => s.replace(/\s+/g, GLUE);
/** "2 x 68.00  136.00": the numbers of the thing named on the line above. */
const NUMBERS_BELOW = /^\s*\d+(?:\.\d+)?\s*(?:\p{L}{1,4}\s*)?[x×@*]\s*(?:₹|rs\.?)?\s*\d[\d,.]*(?:\s*=?\s*(?:₹|rs\.?)?\s*\d[\d,.]*)?\s*$/iu;
const COUNTER = /^\W*(?:counter|token|table|till|lane|covers?|pax|guests?|persons?|kot|queue|seat|shift|pos|bay|cabin|desk)\b\W*(?:no|number|num)?\W*\d{1,4}\W*$/i;
const NUMBER_BRANDS = /^(?:5 star|7 ?up|50 50|3 roses|24 mantra|3 ply|\d in \d|\d (?:pin|way|litre|ltr|kg|gm|ml|inch))\b/i;

const NAME_HEAD = /^(?:item|items|name|description|particulars?|products?|goods|of|medicines?|services?|&|and)$/i;
const SERIAL_HEAD = /^(?:sr|sl|s|no|sno|srno|#)$/i;
const COLUMN_HEAD = /^(?:hsn|sac|hsn\/sac|qty|quantity|unit|uom|rate|price|mrp|disc|discount|amount|amt|total|net|value|taxable|cgst|sgst|igst|gst|tax|batch|exp|expiry|mfg)$/i;
/**
 * Where one space is all that is left between the columns ("Item Qty Rate Amount" over "Dolo 650 3 100.00 300.00"),
 * the heading says how many columns there are, so counting them from the right leaves the name whole.
 */
function splitColumns(list: string[]): string[] {
  const at = list.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && !/\d/.test(l));
  if (at < 0 || /\S\s{2,}\S/.test(list[at])) return list;
  const withUnits = list.slice(at + 1).some((l) => new RegExp(`\\s\\d+\\s(?:${UNIT})\\s\\d`, "i").test(l));
  const heads = list[at].trim().replace(withUnits ? /(?!)/ : /\bunit (?=price|rate|cost)/gi, "").replace(/\b(?:net (?=amount|amt|total)|total (?=amount|amt|value)|taxable (?=value|amount|amt))/gi, "").split(/\s+/).map((h) => h.replace(/^S\.?\s?No\.?$/i, "sno").replace(/[.:]+$/, "")).filter((h) => h !== "%");
  const from = heads.findLastIndex((h) => NAME_HEAD.test(h));
  const columns = heads.slice(from + 1), qty = columns.findIndex((h) => /^(?:qty|quantity)$/i.test(h));
  if (from < 0 || !columns.length || !columns.every((h) => COLUMN_HEAD.test(h)) || !heads.slice(0, from).every((h) => NAME_HEAD.test(h) || SERIAL_HEAD.test(h) || /^(?:qty|quantity)$/i.test(h))) return list;
  const leading = /^q/i.test(heads[0]) ? "Qty" : "Sr", serial = leading === "Qty" || SERIAL_HEAD.test(heads[0]);
  return list.map((l, i) => {
    if (i === at) return `${serial ? `${leading}    ` : ""}Item    ${columns.join("    ")}`;
    const words = l.trim().split(/\s+/), tail = words.slice(-columns.length), front = words.slice(0, -columns.length);
    if (i < at || /\S\s{2,}\S/.test(l) || !/\p{L}{2}/u.test(front.join(" ")) || !tail.every((w) => /\d/.test(w) || new RegExp(`^(?:${UNIT})$`, "i").test(w)) || !/^(?:₹|rs\.?)?[\d,]+(?:\.\d{1,2})?$/i.test(tail.at(-1)!) || (qty >= 0 && !/^\d+(?:\.\d+)?$/.test(tail[qty]))) return l;
    const number = serial && /^\d{1,3}[.)]?$/.test(front[0]) && front.length > 1 ? `${front.shift()}    ` : "";
    return `${number}${front.join(" ")}    ${tail.join("    ")}`;
  });
}

/**
 * Says which numbers beside a name belong to it: "Dolo 650    3    100    300", "Jeans 32    799.00", "5 Star Chocolate".
 * The columns decide, then the sums, then how the other rows look. What stays open is left as it was.
 */
function pinNames(rows: string[], header: string): string[] {
  const heads = header.trim().split(/\s{2,}/).filter(Boolean);
  // "Coke 300 45.00", with single spaces only: the last amount is a column of its own.
  const tight = !header && !rows.some((l) => /\p{L}.*\S\s{2,}\S*\d\.\d{2}\s*$/u.test(l));
  const cut = rows.map((l) => (tight ? l.trim().replace(/^(.*?\p{L}.*?)\s+((?:₹|rs\.?)?\s?[\d,]+\.\d{2})$/iu, "$1    $2") : l.trim()).split(/\s{2,}/));
  const numeric = (c: string) => /\d/.test(c) && !/\p{L}{3}/u.test(c.replace(/\b(?:rs|inr|nos|pcs|kgs?|gms?|ltrs?|pkts?|box|units?|pack)\b/gi, ""));
  const nameAt = (cells: string[]) => { const at = cells.findIndex((c) => isName(c) && !new RegExp(`^\\W*[\\d.,]*\\s*(?:${UNIT})\\W*$`, "i").test(c)); return at >= 0 && at <= 2 && cells.length > at + 1 && cells.slice(at + 1).every(numeric) ? at : -1; };
  const real = cut.filter((c) => nameAt(c) >= 0);
  const share = (re: RegExp) => real.filter((c) => re.test(c[nameAt(c)])).length / (real.length || 1);
  const ends = share(/\p{L}.*\s\d{1,3}(?:\s?(?:nos?|pcs?|pieces?|units?|pkts?)\.?)?$/iu);
  return rows.map((l, i) => {
    // A name alone on its line, with "2 x 68.00  136.00" under it.
    if (NUMBERS_BELOW.test(rows[i + 1] ?? "") && /\p{L}{2}/u.test(l) && !DECIMAL.test(l) && !/₹|\s{2,}|:/.test(l.trim())) return glue(l.trim().replace(/^\d{1,3}[.)]\s+|^1\s+(?=\p{L})/u, ""));
    const cells = cut[i], at = nameAt(cells);
    if (at < 0 || !/\d/.test(cells[at]) || /[:%]$/.test(cells[at])) return l;
    const rest = cells.slice(at + 1), nums = rest.map((c) => toPaise(c.replace(/[^\d.,]/g, ""))), total = nums.at(-1)!;
    const aligned = heads.length > 1 && heads.length === cells.length && !COUNTED.test(heads[at]);
    const proven = rest.length > 2 && nums.slice(0, -1).some((q, a) => nums.slice(0, -1).some((p, b) => a !== b && Math.abs((q / 100) * p - total) <= 1));
    // "2 x Coke 300" and "Coke 300 x 2": the count stays outside the name.
    const [, times, core, by] = cells[at].match(/^(\d{1,3}\s?[x×]\s+)?(.*?)(\s+[x×]\s?\d{1,3})?$/i)!;
    if ((times || by) && isName(core)) {
      cells[at] = `${times ?? ""}${glue(core)}${by ?? ""}`;
      return cells.join("    ");
    }
    let name = cells[at], lead = "";
    const front = name.match(/^(\d{1,3}[.)]?\s+)(?=\p{L})/u);
    if (front && at === 0 && !NUMBER_BRANDS.test(name)) [lead, name] = [front[1], name.slice(front[1].length)];
    // "Shirt x 2", "Noodles 10x", "Bread 13.00" and a tax code in the name are numbers of the row.
    if (/\s(?:[x×@]\s?[\d,.]+|\d+\s?[x×]|\d+[.,]\d+)$/i.test(name) || (!aligned && /hsn|sac/i.test(header) && /\s\d{4,8}(?=\s|$)/.test(name))) return l;
    const end = name.match(/\s(\d{1,5})(?:\s?(?:nos?|pcs?|pieces?|units?|pkts?)\.?)?$/i);
    if (end && !aligned && !proven && !/\b(?:of|no\.?|size|type|model|part|vol)\s+\d+$/i.test(name) && Number(end[1]) <= 100 && total % Number(end[1]) === 0 && (heads.length > 1 || (real.length > 1 ? ends === 1 : Number(end[1]) <= 12))) return l;
    if (end && !aligned && !proven && /\d{4,}$/.test(name)) return l;
    // "緑茶500ml 3個": the count is written behind the name.
    if (!aligned && !proven && /\s\d{1,3}\s?(?:個|个|点|コ|件|개|ชิ้น|шт\.?|stk\.?|szt\.?|uds?\.?)$/iu.test(name)) return l;
    cells[at] = lead + glue(name);
    return cells.join("    ");
  });
}

/** Hides the names of things and of the shop from the rules that look for labels. `own` keeps the real words. */
function markNames(lines: string[], own: string[], trustNames: boolean, doubts: { rows: number; full: number }, language: string) {
  if (language !== "en") return;
  // The shop: one of the first lines, with words of its own and none of the signs of a label.
  const top = lines.findIndex((l) => (!GENERIC.test(tidy(l)) || /^welcome (?:\S+ )?(?:restaurant|hotel|dhaba|bakery|sweets|stores?|mart|traders|foods?|electronics|medicals?|pharmacy|caf[eé]|salon|garage)$/i.test(tidy(l))) && hasWord(l));
  const name = (lines[top] ?? "").split(/\s{2,}/)[0];
  if (top >= 0 && top < 3 && !/[:,@]|\d{4,}|\d\.\d{2}/.test(lines[top]) && ownWords(name).length && ownWords(name.replace(ADDRESS, "")).length && !LEGAL.test(name) && !BUYER.test(name) && !/thank(?:s| ?you)|welcome to|successful|\bpaid to\b/i.test(name) && !findDate(name) && (META.test(name) || TOTAL.test(name) || SMALL_PRINT.test(name) || GENERIC.test(name) || ADDRESS.test(name) || TAX.test(name) || KIND_OF_PLACE.test(name) || PAID.test(name) || STREET.test(name) || PLACE_ABROAD.test(name) || HEADER.test(name))) lines[top] = PLAIN;
  const label = (l: string) => [SUBTOTAL, TAX, DISCOUNT, ROUND, TOTAL, STRONG_TOTAL, PAID, CHANGE, META, FOOTER, NOT_BOUGHT, REFERENCE, NOT_TOTAL, COLUMNS, SUMMING_UP, FEE, ADDRESS, HEADER].some((re) => re.test(l));
  doubts.rows = doubts.full = 0;
  const heads = lines.find((l) => HEADER.test(l) && HEADER_NUM.test(l) && amounts(l).length < 2)?.trim().split(/\s{2,}/).length ?? 0;
  for (let i = top + 1; i < lines.length; i++) {
    const l = lines[i], under = NUMBERS_BELOW.test(lines[i + 1] ?? "");
    const m = l.match(/^(.*?\p{L}.*?)(\s{2,}(?:₹|rs\.?\s?)?-?\d[^\p{L}]*)$/iu) ?? l.match(/^(.*?\p{L}.*?)(\s(?:₹|rs\.?\s?)?-?\d[\d,]*\.\d{2}\s*)$/iu);
    const text = under && !DECIMAL.test(l) ? l : m?.[1];
    if (!text || !label(l)) continue;
    if (/[:#]/.test(text) || !isThing(text) || GSTIN.test(l) || findDate(l)) { if (m && !/[:#]/.test(text) && (SUBTOTAL.test(l) || STRONG_TOTAL.test(l) || TOTAL.test(l))) break; continue; }
    doubts.rows++;
    if (under || (heads > 2 && l.trim().split(/\s{2,}/).length >= heads)) doubts.full++;
    if (trustNames) lines[i] = under && text === l ? PLAIN : `${text.match(/^\s*\d{1,3}[.)]?\s{2,}/)?.[0] ?? ""}${PLAIN}${m![2]}`;
  }
}

/**
 * Reads the bill, and where a row's name holds a word of the bill itself ("Total Care Shampoo", "Date Syrup", "Cash Box"),
 * reads it a second time with that row as a thing bought. The sums decide which reading is right.
 */
/**
 * Big shops print codes among the numbers of a row: "275189  9D/9H  1/EA  1699.00  1699.00  STOR  NA  NA". The item code
 * in front, the tax code and the words behind the last price say nothing we need, and hide the sum.
 */
function dropCodes(own: string[], lines: string[]) {
  const at = lines.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && !DECIMAL.test(l));
  const coded = at < 0 || lines.slice(at, at + 4).some((l) => /\b(?:item|product|article|art|sku|ean|bar) ?-?code\b|\bsku\b|\bean\b/i.test(l));
  for (const list of [own, lines]) for (let i = at + 1; i < list.length; i++) {
    if (!DECIMAL.test(list[i])) continue;
    if (TAX.test(lines[i]) || TOTAL.test(lines[i]) || STRONG_TOTAL.test(lines[i])) break;
    let l = list[i].replace(/(\d\.\d{2})(?:\s+(?:[A-Z]{1,5}|N\/A|-+)(?=\s|$)){2,}\s*$/, "$1").replace(/(\d\.\d{2})\s+[A-Z]{4,5}\s*$/, "$1");
    l = l.replace(/(?<=\s)\d{1,2}[A-Z]\/\d{1,2}[A-Z](?=\s)/g, " ").replace(/(?<=\s)(\d{1,4})\s?\/\s?(?:EA|PCS?|NOS?|UNITS?|SET|PR)(?=\s)/gi, "$1");
    if (coded) l = l.replace(/^\s*\d{5,14}\s+(?=\d+\s+[\d,]+\.\d{2}(?!\d)[\d\s.,]*$)/, "");
    list[i] = l;
  }
}

/**
 * On a crooked or narrow bill a word and its amount can land on different lines: "Total" and, above or below it,
 * "35.60". In a run that takes turns, the way it starts tells which belongs to which. Where every amount slipped by one
 * line ("56.00", "Subtotal 5.32", "Tax 61.32", "Total Due"), the sum has to prove it.
 */
function pairLabels(own: string[], lines: string[]) {
  const word = (l: string) => l.length < 40 && !/\d/.test(l.replace(/\d+(?:\.\d+)?\s*%/g, "")) && [STRONG_TOTAL, TOTAL, SUBTOTAL, TAX, FEE, DISCOUNT, CHANGE, /\b(?:due|balance|service)\b/i, /^\W*(?:ticket|selected|trip|ride|final|offer|total|net|bus|cab)\s*(?:price|fare|charge)\W*$/i].some((re) => re.test(l)) && !INCLUDED.test(l) && !(HEADER.test(l) && HEADER_NUM.test(l));
  const number = (l: string) => /^[^\p{L}\d]*(?:\p{L}{1,3}\.?\s?)?\d[\d,]*(?:\.\d{2}|(?<=\d{3}))\s*\p{L}{0,4}\W*$/u.test(l) && !isCode(l) && amounts(l).length === 1;
  const kinds = lines.map((l) => (word(l) ? "L" : number(l) ? "N" : [STRONG_TOTAL, TOTAL, SUBTOTAL, TAX, FEE].some((re) => re.test(l)) && amounts(l.replace(/\d+(?:\.\d+)?\s*%/g, "")).length === 1 ? "B" : "-")).join("");
  if (!kinds.includes("L")) return;
  const put = (at: number, size: number, pairs: [number, number][]) => { for (const list of [own, lines]) list.splice(at, size, ...pairs.map(([a, b]) => `${list[a].replace(/\s{2,}\S*\d[\d,.]*\D*$/, "")}    ${list[b].match(/(?:₹|rs\.?|\$|€|£)?\s?-?\d[\d,]*(?:\.\d{1,2})?(?=\D*$)/i)?.[0].trim() ?? ""}`)); };
  for (const m of [...kinds.matchAll(/(?:NL)+(?!N)|(?:LN)+(?!L)|NB+L|LB+N/g)].reverse()) {
    const at = m.index, size = m[0].length, all = [...Array(size).keys()].map((i) => at + i);
    if (/^(?:NL)+$|^(?:LN)+$/.test(m[0])) {
      if (at > 0 && m[0][0] === "N" && kinds[at - 1] === "L") continue; // it may as well belong to the word above
      put(at, size, all.filter((i) => kinds[i] === "L").map((i) => [i, m[0][0] === "N" ? i - 1 : i + 1]));
      continue;
    }
    const names = all.filter((i) => kinds[i] !== "N"), values = all.filter((i) => kinds[i] !== "L"), n = values.map((i) => lastAmount(lines[i]) ?? 0);
    if (Math.abs(n.slice(0, -1).reduce((a, b) => a + b, 0) - n.at(-1)!) <= 2) put(at, size, names.map((i, k) => [i, values[k]]));
  }
}

/**
 * "Tea Gold 500g   41  237.65  5%  10230.83", also with the 5% read as "55" or the rate printed without its paise.
 * Taken only when quantity x rate plus a GST rate that this column begins with makes the amount.
 */
function gstRow(l: string): PenRow | null {
  const m = l.match(/^(?:\W*\d{1,3}[.)]?\s+)?(\p{L}.*?)\s{2,}(?:\d{4,8}\s+)?(\d{1,4})\s+(?:₹|rs\.?|r5\.)?\s?(\d[\d,]*(?:\.\d{2})?)\s+(\d{1,2}\S{1,2}|\d{1,3})\s+(?:₹|rs\.?|r5\.)?\s?(\d[\d,]*(?:\.\d{2})?)$/iu);
  if (!m) return null;
  const qty = Number(m[2]), unitPrice = toPaise(m[3]), total = toPaise(m[5]), slack = m[3].includes(".") ? 1 : 50;
  const fits = qty > 0 && RATES.some((r) => m[4].startsWith(String(r)) && Math.abs(qty * unitPrice * (1 + r / 100) - total) <= qty * slack * (1 + r / 100) + slack);
  return fits ? { description: tidy(m[1]), qty, unitPrice, total, check: false } : null;
}

const LOOKS: Record<string, string> = { A: "4", H: "4", S: "5", s: "5", I: "1", l: "1", O: "0", o: "0", B: "8", Z: "2", z: "2", G: "6", b: "6", g: "9", q: "9", T: "7", "\\": "1", "|": "1" };
/** "2H80.00" is 2480 and "4\\0" is 410. In paise, or 0 when it is no number. */
const penDigit = (w: string) => { const n = [...w].map((c) => LOOKS[c] ?? c).join("").replace(/,/g, ""); return /^\d{1,6}(?:\.\d{2})?$/.test(n) ? n : ""; };
const penNumber = (w: string) => toPaise(penDigit(w) || "0");

/** The same number but for one digit: read wrong, left out or read twice. */
function oneSlip(a: string, b: string): boolean {
  if (a.length > b.length) [a, b] = [b, a];
  if (b.length - a.length > 1) return false;
  return [...b].some((_, i) => b.slice(0, i) + b.slice(i + 1) === (a.length === b.length ? a.slice(0, i) + a.slice(i + 1) : a));
}

type PenRow = Pick<ExtractedItem, "description" | "qty" | "unitPrice" | "total" | "check">;
/**
 * Pen on paper: a rate, a quantity or an amount in the table may be misread. Each row offers the amount as written and
 * quantity x rate. If one choice, and only one, makes the bill's total to the paisa, that is what the bill says:
 * "Paint Brush  4  SS  220/-" is 4 at 55, and "Biscuit  4  25  106" is 100.
 */
type PenTable = { name: string; count: number; rate: number; cells: number; options: { amount: number; cost: number }[] }[];
/** The rows between the heading and the first line of the summary. Null when one of them has no amount to go by. */
function penTable(lines: string[], own: string[]): PenTable | null {
  const table: PenTable = [];
  for (const [i, line] of lines.entries()) {
    if (TOTAL.test(line) || STRONG_TOTAL.test(line) || SUBTOTAL.test(line) || TAX.test(line) || DISCOUNT.test(line) || PAID.test(line) || SUMMING_UP.test(line)) break;
    // The name may be missing or a scrawl: "4  55  220/-", "31dd  2  180  360/-". The numbers still count.
    const l = own[i].trim(), m = l.match(/^(?:\d{1,2}[.)]\s+)?((?=\S*[\p{L}\p{M}])\S.*?)\s{2,}(\S.*)$/u) ?? (/^[^\p{L}]*$/u.test(l.replace(/\s*\/[-=]\s*$/, "")) && l.split(/\s+/).length > 1 ? [l, "", l] : null);
    const cells = m?.[2].replace(/\s*\/[-=]\s*$/, "").split(/\s+/).map((c) => c.replace(/^(?:₹|rs\.?)/i, "").replace(/^\D+(?=\d)/, "")) ?? [];
    const amount = penNumber(cells.at(-1) ?? "");
    const rate = penNumber(cells.at(-2) ?? ""), count = cells.length > 2 ? penNumber(cells.at(-3)!) / 100 : 0;
    const product = Number.isInteger(count) && count > 0 && count < 1000 ? count * rate : 0;
    if (!m || !(amount || product)) return null;
    const proved = product === amount || (!product && rate > 0 && amount % rate === 0 && amount / rate <= 50);
    const name = tidy(m[1]);
    table.push({ name: (name.match(/\p{L}/gu)?.length ?? 0) > 1 ? name : "", count, rate, cells: cells.length, options: [...(amount ? [{ amount, cost: proved ? 0 : 1 }] : []), ...(product && product !== amount ? [{ amount: product, cost: 2 }] : [])] });
  }
  return table.length && table.length <= 14 ? table : null;
}

/** See above: the one choice of amounts that makes the total. */
function rowsToTotal(table: PenTable, total: number): PenRow[] | null {
  let best: { cost: number; pick: number[] } | null = null, same = false;
  const go = (at: number, sum: number, cost: number, pick: number[]) => {
    if (sum > total || (best && cost > best.cost)) return;
    if (at === table.length) {
      if (sum !== total) return;
      same = !!best && best.cost === cost;
      best = { cost, pick };
      return;
    }
    for (const o of table[at].options) go(at + 1, sum + o.amount, cost + o.cost, [...pick, o.amount]);
  };
  go(0, 0, 0, []);
  if (!best) {
    // All rows but one are right. What the total leaves for that one must be a multiple of its rate, and one digit away from
    // what was read: "2  140  28" under a total that asks for 280.
    const rest = table.reduce((a, t) => a + t.options[0].amount, 0);
    const fits = table.flatMap((t, i) => {
      const need = total - rest + t.options[0].amount;
      return t.options[0].cost && t.rate && need > 0 && need % t.rate === 0 && need / t.rate <= 50 && oneSlip(String(need / 100), String(t.options[0].amount / 100)) ? [{ cost: 3, pick: table.map((x, k) => (k === i ? need : x.options[0].amount)) }] : [];
    });
    if (fits.length === 1) best = fits[0];
  }
  if (!best || same) return null;
  return (best as { pick: number[] }).pick.map((amount, i) => {
    const { name, count, rate, cells } = table[i], each = amount / rate;
    // The rate that the quantity asks for, next to the one that was read: "710" for 110.
    const should = count > 0 && Number.isInteger(count) && amount % count === 0 ? String(amount / count / 100) : "", read = String(rate / 100);
    const close = oneSlip(should, read);
    const qty = cells === 1 ? 1 : rate && Number.isInteger(each) && each > 0 && each <= 50 && !(close && count !== each) ? each : should && (close || (!rate && count < 100)) ? count : 0;
    return { description: name || `Item ${i + 1} (name not clear)`, qty: qty || 1, unitPrice: amount / (qty || 1), total: amount, check: !qty };
  });
}

/**
 * Pen on paper, under "Qty  Rate  Amount": a 4 that looks like an A or an H. "A  95  380" is 4 x 95, so there the letter
 * is put right only when quantity x rate then makes the amount. And "Totat    358S" at the foot is the total.
 */
function penDigits(text: string): string {
  const lines = text.split("\n"), head = lines.findIndex((l) => /\b(?:qty|quantity|मात्रा|नग)(?!\p{L})/iu.test(l) && /(?:\b(?:rate|price|amount|amt)\b|राशि|दर|रकम)/iu.test(l));
  if (head < 0) return text;
  for (let i = head + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(.*?\p{L}.*?\s{2,})(\S.*)$/u), end = lines[i].match(/(\/[-=])?\s*$/)![0];
    if (!m) continue;
    const cells = m[2].slice(0, m[2].length - end.length).trim().split(/\s+/), read = cells.map(penDigit);
    if (cells.length === 1 && /^\W*(?:g(?:rand|\.)?\s*)?[TtJjIF][oO0a][tTfl][aoO0][lLtiI1]\W*$/.test(m[1]) && /\d/.test(cells[0]) && read[0]) lines[i] = `Total    ${read[0]}${end}`;
    else if (cells.length === 3 && read.every(Boolean) && cells.some((c) => /\p{L}/u.test(c)) && Number(read[0]) > 0 && Math.abs(Number(read[0]) * Number(read[1]) - Number(read[2])) < 0.01) lines[i] = `${m[1]}${read.join("  ")}${end}`;
  }
  return lines.join("\n");
}

/** Pen on paper: "1515/-" is often read as "15151-", ten times too much, and "1885/-" as "188S/-". */
function penAmounts(text: string): string {
  text = text.replace(/(?<=\s|₹|[Rr]s\.?)\d[\dSOB]{1,6}(?=\s?(?:\/[-=]|\.\d{2})[ \t]*$)/gm, (n) => n.replace(/S/g, "5").replace(/O/g, "0").replace(/B/g, "8"));
  text = penDigits(text);
  // "Date 2218126" or "1215/26": a stroke of 22/8/26 was taken for a 1. Only when it can be cut in one way.
  text = text.replace(/((?:\bdate|\bdt|दिनांक|तारीख)\s*[.:]*\s*)(\d{1,2}(?:\s*\/\s*)?\d{1,5}(?:\s*\/\s*)?\d{2,4})(?![\d/])/giu, (all, word: string, n: string) => {
    const digits = n.replace(/\s/g, "");
    if (digits.split("/").length > 2 || (digits.length < 6 && !digits.includes("/"))) return `${word}${digits}`;
    const cuts = [1, 2].flatMap((d) => [1, 2].map((m) => digits.match(new RegExp(`^(\\d{${d}})[1/](\\d{${m}})[1/](2\\d|202\\d)$`)))).filter((c) => c && Number(c[1]) > 0 && Number(c[1]) < 32 && Number(c[2]) > 0 && Number(c[2]) < 13);
    return cuts.length === 1 ? `${word}${cuts[0]![1]}/${cuts[0]![2]}/${cuts[0]![3]}` : all;
  });
  // One such ending can be anything ("Sector 31-"). Two amounts at the end of a row are the shopkeeper's habit.
  const slash = /(?<=[ \t]|₹|rs\.?)(\d[\d,]*)[1lI|](?=[-=][ \t]*$)/gim, seen = text.match(slash)?.length ?? 0;
  return seen && seen + (text.match(/\d\s?\/[-=]/g)?.length ?? 0) >= 2 ? text.replace(slash, "$1/") : text;
}

export function parseBill(original: string, engine: Extraction["engine"] = "ocr", hint = "", model?: TotalModel): Extraction {
  const doubts = { rows: 0, full: 0 };
  const first = readBill(original, engine, hint, model, false, doubts);
  if (!doubts.rows) return first;
  const second = readBill(original, engine, hint, model, true, doubts);
  const adds = (x: Extraction) => x.items.length > 0 && x.total > 0 && x.certainty.total !== "guess" && !x.issues.some((i) => /add up|unclear|marked rows|No printed/.test(i));
  return adds(second) && (!adds(first) || doubts.full === doubts.rows) ? second : first;
}

function readBill(original: string, engine: Extraction["engine"], hint: string, model: TotalModel | undefined, trustNames: boolean, doubts: { rows: number; full: number }): Extraction {
  // No bill prints a line this long. Without a limit, a strange PDF could keep the app busy for minutes.
  // "G.Amt 707.10 Ds.Amt 14.14 CGST Amt 41.58 Net Amt. 776.00": every label with its own amount, all on one line.
  original = original.replace(/^(?:[ \t]*(?!(?:eur|usd|inr|rs|gbp|aed|sar|rm)\b)\p{L}[\p{L}.\/ ]{1,22}[:\s.]*\d[\d,]*\.\d{2}(?!\d)){3,}.*$/gimu, (l) => l.replace(/(\d\.\d{2})\s+(?=\p{L}.*\d)/gu, "$1\n"));
  original = penAmounts(original);
  // "You have paid INR 5000  You saved INR 349" are two facts. And small or thin print turns ₹ into 天, T or F.
  original = original.replace(/(\d)\s+(?=you (?:have )?saved\b)/gi, "$1\n");
  if (/₹|\binr\b|\brs\b|gst|\bindia\b/i.test(original)) original = original.replace(/[天更き뀨](?=\s?\d)/g, "₹").replace(/(?<=(?:total|fare|price|amount|amt|fee|paid|cash|upi|bill|tax|taxes|charges?|\))\W*\s)[TFf#](?=\d[\d,]*(?:\.\d{1,2})?\s*$)/gm, "₹");
  const tidyText = plainDigits(splitJoined(original.replaceAll(GLUE, "").replace(/[^\n]{300}/g, "$&\n").replace(/(\d[.,]\d{2}) {3,}(?=(?:grand |net )?total\s+(?:₹|rs\.?)?\s?\d)/gi, "$1\n").replace(/^.*\|.*\|.*\|.*$/gm, (l) => l.replace(/^\s*\|\s*|\s*\|\s*$/g, "").replace(/\s*\|\s*/g, "    ")), engine).replace(/\b[I1l]NV[O0][I1l]CE\b/g, "INVOICE").replace(/天(?=\d)/g, original.includes("₹") ? "₹" : "$&")).replace(/([-/.]20\d{2})(?=\d{2}:\d{2})/g, "$1 ").replace(/(?<![\p{L}\d.,])0(?=[a-z]{2})(?!kg|gm|ml|mm|cm|pcs|nos|ltr|ff)/gu, "O").replace(/\b(TOTAL|AMOUNT)(?=(?:AED|SAR|QAR|KWD|BHD|OMR|USD|EUR|GBP|SGD|MYR|INR)\b)/g, "$1 ").replace(/\b([CSI]?GST|UTGST|VAT)(?=\d{1,2}(?:\.\d+)?\s*%)/gi, "$1 ").replace(/[\u3040-\u30ff\u3400-\u9fff](?: [\u3040-\u30ff\u3400-\u9fff]){2,}/g, (w) => w.replaceAll(" ", ""))
    // "899  89.9  809.1": the till dropped the last zero. A size in a name ("Kettle 1.5") has no number before it.
    .replace(/(?<=^|[\s₹(-])(\d[\d,]+\.\d)(?=\)?\s*$|\)?\s+[-(₹]{0,2}\d)|(?<=\d%?[ \t]+[-(₹]{0,2})(\d\.\d)(?=\)?\s*$|\)?\s+[-(₹]{0,2}\d)/gm, "$&0");
  const language = hint || findLanguage(tidyText) || "en";
  const { code: currency, guess: guessed } = findCurrency(tidyText, language);
  const signless = currency === "INR" || !currency ? tidyText : dropSigns(language === "ja" ? tidyText.replace(/\\(?=\d)/g, "").replace(/(?<=\d)\s?[※軽*]/g, "") : tidyText);
  const text = joinCents(plainGroups(plainDecimals(spaceOut(signless, language)), currency));
  const cash = (n: number) => money(n, currency || "INR");
  // A till that prints "89.9" drops zeros everywhere, so its "1499" is 1,499 rupees and not a 14.99 that lost its point.
  const short = original.match(/(?<![\d.,])\d[\d,]*\.\d(?=\)?(?:\s|$))/g)?.length ?? 0, full = original.match(/\d\.\d{2}(?![\d.])/g)?.length ?? 0;
  const decimals = (text.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) >= 3 && !(short > 0 && short >= full);
  // Two copies, line by line: the bill's own words to show, and an English one for the rules to read.
  const own = text.split(/\r?\n/).map((l) => l.replace(/\t/g, "  ").trim().replace(/(?<!\S)\p{Lu}(?: \p{Lu}){3,}(?!\S)/gu, (w) => w.replaceAll(" ", ""))).filter(Boolean); // "S U M M E"
  const lines = own.map((l) => joinThousands(toEnglish(datesToEnglish(l, language), language).trim(), language));
  // "Bluetooth Speaker Mini" with "1  1,270.34  1  1,499.00" under it: a long name pushed the numbers down a line.
  for (let i = lines.length - 1; i > 0; i--) {
    const row = own[i].match(/^(\d{1,3})\s{2,}([^\p{L}]+)$/u), over = own[i - 1];
    if (!row || !/(?:^|\s)\d{1,3}\s/.test(row[2]) || (row[2].match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) < 3 || !hasWord(over) || DECIMAL.test(over) || COLUMNS.test(lines[i - 1]) || /\s{2,}|:/.test(over)) continue;
    own.splice(i - 1, 2, `${row[1]}  ${over}  ${row[2]}`);
    lines.splice(i - 1, 2, `${row[1]}  ${lines[i - 1]}  ${row[2]}`);
  }
  // "2 x Raita" with its price alone on the next line, as food apps print it.
  for (let i = lines.length - 1; i > 0; i--) {
    const price = own[i].match(/^(?:₹|rs\.?)?\s?(\d[\d,]*(?:\.\d{1,2})?)$/i)?.[1], over = own[i - 1].match(/^(\d{1,2})\s?[x×]\s(\p{L}.*)$/iu);
    if (!price || !over || DECIMAL.test(own[i - 1])) continue;
    own.splice(i - 1, 2, `${over[2]}    ${over[1]}    ${price}`);
    lines.splice(i - 1, 2, `${lines[i - 1].replace(/^\d{1,2}\s?[x×]\s/i, "")}    ${over[1]}    ${price}`);
  }
  // "122 pcs @ 18.90    2,305.80 SR" under a name says the same as "122 x 18.90  2,305.80".
  if (language === "en") for (const list of [own, lines]) list.splice(0, list.length, ...splitColumns(list));
  for (const list of [own, lines]) for (let i = 1; i < list.length; i++) list[i] = list[i].replace(/^(\d+(?:\.\d+)?)\s*(?:\p{L}{1,4}[².]?\s*)?@\s*(?:₹|rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)\s+(?:₹|rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)(?:\s+[A-Z]{1,3})?$/iu, "$1 x $2    $3");
  pairLabels(own, lines);
  dropCodes(own, lines);
  markNames(lines, own, trustNames, doubts, language);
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

  const headerAt = lines.findIndex((l) => HEADER.test(l) && HEADER_NUM.test(l) && amounts(l).length < 2 && !/^\W*(?:items?|food) total\W*(?:rs\.?|₹)?\s*\d/i.test(l));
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
    const number = (word: string) => l.match(new RegExp(`(?:${word})\\.?\\s*(?:no|number|num|id|#)?\\s*[.:#\\s-]*([A-Z0-9][A-Z0-9/-]*\\d[A-Z0-9/-]*)`, "i"));
    const inv = number("invoice|bill|receipt|(?<!\\p{L})inv(?![-/]\\d)") ?? (/invoice\s*(?:no|number)/i.test(english) ? null : number("order"));
    if (inv && inv[1].length > 2 && !dateOn(inv[1]) && inv[1] !== invoiceNo && inv[1] !== corrects) {
      if (/(?:invoice|bill)\s*(?:no|number)\b/i.test(l)) numbers.add(inv[1]);
      // On a refund, a plain "Invoice No" is the bill being refunded.
      if (refund) refundFor ||= inv[1];
      else invoiceNo ||= inv[1];
    }
    // Small shops: "Bill No 57", or the "No. 146" printed on the pages of a bill book.
    else if (!refund && !invoiceNo) invoiceNo = l.match(/(?:invoice|inv|bill|receipt|order)\.?\s*(?:(?:no|number)\b|#)[\s.:#-]*(\d{1,2})(?=\s{2,}|\s*$)/i)?.[1] ?? (l === lines[headerAt] || lines.indexOf(l) > 8 ? "" : l.match(/^\W*no\s*[.:]?\s*(\d{1,6})(?=\s{2,}|\s*$)/i)?.[1] ?? "");
    if (/due\s*(date|on|by)|pay\s*(by|before)|last date/i.test(l)) {
      const at = l.search(/due\s*(date|on|by)|pay\s*(by|before)|last date/i);
      dueDate ||= dateOn(l.slice(at));
      if (!date && /date/i.test(l.slice(0, at))) date = dateOn(l.slice(0, at));
      continue;
    }
    // "Warranty period for" is small print. A period of time has a number in it.
    if (/billing\s*period|bill\s*period|^\W*(?:\w+\s+)?period\b/i.test(l) && !/warranty|return|exchange|notice|grace/i.test(l)) {
      const value = l.replace(/.*?period\s*[:\-]?\s*/i, "").trim();
      if (/\d/.test(value)) period ||= value;
      continue;
    }
    if (!date && /date|dt[.:]|dated/i.test(l) && !/expiry|exp\.|mfg|delivery date/i.test(l)) date = dateOn(l.slice(l.search(/date|dt[.:]/i))) || dateOn(l);
  }
  if (!invoiceNo && !refund) invoiceNo = lines.map((l) => l.match(OTHER_NO)?.[1] ?? "").find((x) => x && !dateOn(x)) ?? "";
  // Online shops print the day of the order and the day of the bill. The bill's own counts.
  const itsOwn = lines.map((l) => { const at = l.search(/(?:invoice|bill|receipt|booking)\s*date/i); return at < 0 ? "" : dateOn(l.slice(at)); }).find(Boolean);
  if (itsOwn) date = itsOwn;
  if (date) certainty.date = "labelled";
  else {
    date = lines.map(dateOn).find((d) => d && d !== dueDate) ?? "";
    if (date) certainty.date = "guess";
  }
  // One misread digit in a photo still makes a valid date, so only a date printed twice is sure.
  if (engine === "ocr" && date && lines.filter((l) => dateOn(l) === date).length < 2) certainty.date = "guess";
  invoiceNo = invoiceNo.replace(/(?<=\d)(?:dated?|dt)$/i, ""); // "6612Date:" where the gap was lost
  if (invoiceNo) certainty.invoiceNo = "labelled";
  if (dueDate) certainty.dueDate = "labelled";

  // --- money summary ---
  let subtotal = 0, discount = 0, tax = 0, roundOff = 0;
  const gstLines: number[] = [];
  const offs: number[] = [];
  let totalTax = 0;
  // "To Pay ₹4828.48" can also stand at the very top, over the things bought.
  const summaryAt = lines.findIndex((l, i) => i > headerAt && !(/^\W*to\s*pay\b/i.test(l) && !lines.slice(headerAt + 1, i).some((x) => DECIMAL.test(x))) && (SUBTOTAL.test(l) || STRONG_TOTAL.test(l) || (TOTAL.test(l) && !NOT_TOTAL.test(l)) || (TAX.test(l) && !/gstin/i.test(l) && amounts(l).length > 0 && (headerAt >= 0 || language !== "en"))) && lastAmount(l) !== undefined);
  const tableAt = lines.findIndex((l, i) => i > Math.max(summaryAt, 0) && summaryAt >= 0 && TAX_TABLE.test(l) && !DECIMAL.test(l));
  const summary = summaryAt < 0 ? [] : lines.slice(summaryAt, tableAt < 0 ? undefined : tableAt).map(moneySide);
  let wide: number[] = []; // every number on a subtotal line that runs under the whole table
  for (const [i, l] of summary.entries()) {
    if (!i && SUBTOTAL.test(l)) wide = amounts(l);
    const n = lastAmount(ROUND.test(l) && decimals ? l.replace(/(?<![\d.,])0(\d{2})(?=\W*$)/, "0.$1") : l);
    if (n === undefined || /gstin/i.test(l)) continue;
    if (SUBTOTAL.test(l)) subtotal ||= n;
    else if (ROUND.test(l) && !/total/i.test(l)) roundOff = /\(\s*-|-\s*(₹|rs\.?)?\s*\d/i.test(l) ? -Math.abs(n) : n;
    else if (/total tax|tax amount|total\s*(c?s?gst|vat)/i.test(l)) totalTax ||= n;
    else if (NOT_TOTAL.test(l)) continue;
    else if ((l.match(/\b(?:amount|cgst|sgst|igst|taxable|net|others?|discount)\b/gi)?.length ?? 0) > 3 && amounts(l).length < 2) continue; // the headings of a tax table
    else if (DISCOUNT.test(l)) offs.push(Math.abs(n));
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
  // "Total Discount 262.00" and further down "You Saved 262.00" is one discount, unless the sums need both.
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0), once = sum([...new Set(offs)]), twice = sum(offs);
  const shownBelow = summary.flatMap((l) => (NOT_TOTAL.test(l) || DISCOUNT.test(l) ? [] : amounts(l)));
  const needsBoth = once !== twice && shownBelow.some((a) => a > twice && shownBelow.some((b) => Math.abs(a - twice + tax + roundOff - b) <= 5));
  discount = needsBoth ? twice : once;
  // "Less 10%  89.90" or "Offer  89.90" says nothing by itself, but 899.00 less 89.90 is the 809.10 printed below.
  if (!discount) for (const [i, l] of summary.entries()) {
    const n = Math.abs(lastAmount(l) ?? 0);
    if (!n || !MONEY_OFF.test(l) || [SUBTOTAL, STRONG_TOTAL, TOTAL, TAX, REFERENCE, PAID, ROUND].some((re) => re.test(l))) continue;
    const from = summary.slice(0, i).map((x) => lastAmount(x) ?? 0), to = summary.slice(i + 1).map((x) => lastAmount(x) ?? 0);
    if (from.some((a) => a > n && to.some((b) => b > 0 && Math.abs(a - n - b) <= 99))) { discount = n; break; }
  }
  // "Sub-Total  51  32898  5127.84  38025.84": the value before tax is the subtotal, not the last number.
  const before = tax ? wide.find((n) => n < subtotal && Math.abs(n + tax - subtotal) <= 100) : undefined;
  if (before) subtotal = before;
  if (tax) certainty.tax = "labelled";
  if (discount) certainty.discount = "labelled";

  // "Total Amount 797", tax, "Total 940.46": when tax and discount lead from the first total to the last, the last is the bill.
  const printed = summary.filter((l) => (STRONG_TOTAL.test(l) || TOTAL.test(l) || SUBTOTAL.test(l)) && !NOT_TOTAL.test(l) && !PAID.test(l) && !CHANGE.test(l) && !DISCOUNT.test(l) && !REFERENCE.test(l)).map((l) => lastAmount(l) ?? 0).filter((n) => n > 0);
  const extras = summary.filter((l) => FEE.test(l) && !TAX.test(l)).reduce((a, l) => a + (amountAfter(l, FEE) ?? 0), 0);
  const finalOne = printed.length > 1 && printed.at(-1) !== printed[0] && (tax || discount) && Math.abs(printed[0] - discount + tax + roundOff + extras - printed.at(-1)!) <= 100 ? printed.at(-1)! : 0;
  if (finalOne) subtotal ||= printed[0];

  // --- line items ---
  const items: ExtractedItem[] = [];
  // A gas cylinder comes with a table of what was delivered. A meter reading does not.
  const isUtility = bill.docType === "Utility bill" && !(headerAt >= 0 && own.slice(headerAt + 1).some((l) => denseRow(l, lines[headerAt]))) && !(bill.categoryId === "bills-utilities/gas" && headerAt >= 0 && /\b(?:qty|quantity)\b.*\b(?:rate|price)\b/i.test(lines[headerAt]));
  if (!isUtility) {
    const hasHsn = headerAt >= 0 && /hsn|sac/i.test(lines[headerAt]);
    // "Payment Details" and "Tax Summary" stand under the things bought, also where the total itself was not found.
    const over = headerAt < 0 ? -1 : lines.findIndex((l, i) => i > headerAt && /^\W*(?:payment|tender|tax|gst)\s*(?:details?|summary|modes?|break\W?up|analysis)\b/i.test(l) && lines.slice(headerAt + 1, i).some((x) => DECIMAL.test(x)));
    const end = Math.min(summaryAt < 0 ? lines.length : summaryAt, over < 0 ? lines.length : over);
    // "Qty Rate Amount": then in "1  290  290.00" the 1 is the quantity.
    const [qtyAt, rateAt] = headerAt < 0 ? [-1, -1] : [/\b(?:qty|quantity|nights?)\b/i, /\b(?:rate|price|mrp)\b/i].map((re) => lines[headerAt].search(re));
    const qtyFirst = qtyAt >= 0 && rateAt > qtyAt, rateFirst = rateAt >= 0 && qtyAt > rateAt && !/\b(?:rate|price)\b/i.test(lines[headerAt].slice(qtyAt)); // not "MRP  Qty  Rate"
    const body = lines.slice(headerAt + 1, end);
    const bodyOwn = pinNames(own.slice(headerAt + 1, end).map((l) => (headerAt < 0 ? withoutCode(l, "") : withoutCode(withoutBatch(joinName(keepSize(l), lines[headerAt]), lines[headerAt]), lines[headerAt]))), headerAt < 0 ? "" : lines[headerAt]);
    // Without a heading over the rows, everything down to the last number, date or address above the first price is the
    // top of the bill: "Fresh Mart 13" is a shop, not something for ₹13.
    const priceAt = body.findIndex((l) => !findDate(l) && (DECIMAL.test(l) || /₹\s?\d|\brs\.?\s?\d/i.test(l) || NUMBERS_BELOW.test(l)));
    const headEnd = headerAt >= 0 ? -1 : body.findLastIndex((l, i) => (priceAt < 0 || i < priceAt) && (/\b(?:invoice|inv|bill|receipt|order|token)\.?\s*(?:no|number|id|#)|\bdate\b|gstin|fssai|cashier|(?:phone|ph|tel|mob|mobile|contact)\b[^\p{L}]*\d{3}/iu.test(l) || GSTIN.test(l) || !!findDate(l)));
    // Paise in the tax lines say nothing about rows that are all in whole rupees.
    const priced = body.filter((l) => /\d\s*$/.test(l) && /\p{L}/u.test(l));
    const rowDecimals = decimals && (language !== "en" || priced.length < 1 || body.some((l) => DECIMAL.test(l) && !DISCOUNT.test(l) && !MONEY_OFF.test(l) && !TAX.test(l) && !ROUND.test(l)));
    const leads: number[] = []; // the number each row starts with: a quantity, or only 1, 2, 3
    let above: { qty: number; price: number } | null = null; // "6 x 0.90" printed over the row it explains
    const used = new Set<number>();
    /** A line that holds only an item's name, perhaps with its barcode. */
    const nameOn = (i: number) => {
      const l = body[i];
      if (!l || used.has(i) || DECIMAL.test(l) || !isName(l) || COLUMNS.test(l) || META.test(l) || FOOTER.test(l) || (headerAt < 0 && isAddress(l, headerAt + 1 + i)) || findDate(l) || (headerAt + 1 + i === 0 && !NUMBERS_BELOW.test(body[1] ?? ""))) return "";
      // Scraps of background can stand beside the name, so keep the part with the most letters.
      const parts = bodyOwn[i].replace(/[|]/g, " ").replace(/\b\d{4,}\b/g, "  ").split(/\s{2,}/);
      const letters = (x: string) => x.match(/[\p{L}\p{M}]/gu)?.length ?? 0;
      return tidy(parts.reduce((a, b) => (letters(b) > letters(a) ? b : a))).replaceAll(GLUE, " ");
    };
    let inSerials = false;
    for (const [n, l] of body.entries()) {
      if (n <= headEnd || COUNTER.test(l)) continue;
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
      const boughtCover = DECIMAL.test(l) && !!w; // "Extended Warranty 2 Years  1  3999.00" is something bought
      if (w && last && !boughtCover) {
        last.warrantyMonths ||= Number(w[1] ?? w[3]) * (/month/i.test(w[2] ?? w[4]) ? 1 : 12);
        continue;
      }
      if (META.test(l) || NOT_BOUGHT.test(l) || REFERENCE.test(l) || GSTIN.test(l) || (headerAt < 0 && (FOOTER.test(l) || isAddress(l, headerAt + 1 + n) || findDate(l)))) continue;
      if (language !== "en" && decimals && !DECIMAL.test(l)) continue; // no price on this row
      // "2 Stk x 0.99" or "0.345 kg x 12.90" printed under the row it explains.
      const count = l.match(/^\s*(\d+(?:\.\d{1,3})?)\s*(\p{L}{0,5})\.?\s*[x×*@]\s*(\d+(?:\.\d{1,2})?)(?:\s*\/?\s*\p{L}{0,4})?\s*$/iu);
      if (count && last && Math.abs(Number(count[1]) * Number(count[3]) * 100 - last.total) <= 2) {
        Object.assign(last, { qty: Number(count[1]), unitPrice: toPaise(count[3]), unit: /^kg$/i.test(count[2]) ? "kg" : last.unit });
        continue;
      }
      above = count ? { qty: Number(count[1]), price: toPaise(count[3]) } : above;
      if (count?.[2] && last) continue; // the same, but misread: no new row
      if (items.length && ROUND.test(l) && !/total/i.test(l) && Math.abs(lastAmount(l) ?? 99_00) < 10_00) {
        roundOff = /\(\s*-|-\s*(?:₹|rs\.?)?\s*\d/i.test(l) ? -Math.abs(lastAmount(l)!) : lastAmount(l)!;
        continue;
      }
      // Bottles brought back and price cuts sit among the rows as minus amounts: "-2.00 A" or "0.25-".
      const minus = l.match(/\p{L}.*?(?:-\s?(\d+\.\d{2})|(\d+\.\d{2})\s?-)\s*[A-Z]?$/u);
      // The same in whole rupees or with a comma, where the words say it is money off: "10% OFF  -1,297.00".
      const cutBy = !minus && items.length > 0 && (MONEY_OFF.test(l) || DISCOUNT.test(l)) ? l.match(/\p{L}.*\s[-(]\s?(?:₹|rs\.?)?\s?(\d[\d,]*(?:\.\d{1,2})?)\)?\s*$/iu) : null;
      if ((minus || cutBy) && items.length + n > 0) {
        discount += toPaise(cutBy?.[1] ?? minus![1] ?? minus![2]);
        continue;
      }
      // "Diwali Discount  100.00" among the rows of a bill without a subtotal: money off, not a thing.
      const off = items.length > 0 && !REFERENCE.test(l) ? l.match(/(?:discount|disc\.?|rebate|concession|coupon|promo)\W*(?:@?\s*\d+(?:\.\d+)?\s*%\W*)?\s[-(\s]*(?:₹|rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)\s*\)?\s*$/i) : null;
      if (off && amounts(off[1]).length) {
        discount += toPaise(off[1]);
        certainty.discount = "labelled";
        continue;
      }
      // A long name runs on to a second line: "Mobile Cover" and under it "Redmi 13". It has no price of its own.
      const next = body.slice(n + 1).find((x) => DECIMAL.test(x));
      const goesOn = next === undefined || hasWord(next);
      if (headerAt >= 0 && decimals && last && !used.has(n) && goesOn && n > 0 && (DECIMAL.test(body[n - 1]) || used.has(n - 1)) && !DECIMAL.test(l) && !/\s{2,}|[:%]/.test(bodyOwn[n]) && l.length < 40 && !FOOTER.test(l) && !FEE.test(l)) {
        last.description = `${last.description} ${tidy(bodyOwn[n]).replaceAll(GLUE, " ")}`;
        used.add(n);
        continue;
      }
      const it = denseRow(own[headerAt + 1 + n], lines[headerAt] ?? "") ?? solveRow(bodyOwn[n], hasHsn, qtyFirst, rateFirst) ?? (headerAt >= 0 ? tableRow(bodyOwn[n], hasHsn, rowDecimals, qtyFirst, rateFirst) : null) ?? parseItem(bodyOwn[n], hasHsn, rowDecimals, rateFirst);
      if (!it) continue;
      // "Root Canal Sitting 1    1200.00" under the two columns "Treatment    Amount", the 1 is part of the name.
      const numbered = headerAt >= 0 && lines[headerAt].trim().split(/\s{2,}/).length === 2 && !COUNTED.test(lines[headerAt]) && bodyOwn[n].match(/^(.*\p{L}.*\s(\d{1,3}))(?:\s{2,}|\t|\s*\|\s*)[^\p{L}\d]*[\d,]+(?:\.\d{1,2})?\s*$/u);
      if (numbered && it.qty === Number(numbered[2])) Object.assign(it, { description: tidy(numbered[1]), qty: 1, unitPrice: it.total });
      // Under "Rate  Qty  Disc  Net" the row "499  2  99.80  898.20" is 2 pieces for 499.
      const [one, two] = amounts(l.replace(/^.*\p{L}\S*/u, ""));
      if (rateFirst && it.qty > 1 && Math.abs(it.qty * it.unitPrice - it.total) > 100 && one === it.qty * 100 && two === it.unitPrice && two % 100 === 0) Object.assign(it, { qty: two / 100, unitPrice: one });
      if (!isName(it.description)) {
        // Many tills print the name above or below the price.
        const at = [n - 1, n + 1].find((i) => nameOn(i));
        if (at !== undefined) {
          it.description = nameOn(at);
          used.add(at);
        } else if (!/\p{L}{2}/u.test(it.description) || (headerAt < 0 && it.unitPrice === it.total && !it.check && amounts(l).length < 2)) continue; // a scrap, not an item
      }
      const times = it.qty === 1 && it.unitPrice === it.total ? it.description.match(/^(\d{1,3})\s?[x×]\s+(?=\S*\p{L})(.*)$/iu) : null;
      if (times && Number(times[1]) > 0) Object.assign(it, { description: times[2], qty: Number(times[1]), unitPrice: Math.round(it.total / Number(times[1])) });
      const lead = Number(bodyOwn[n].match(/^\s*(\d{1,2})(?:\s+(?=\p{L})|\s{2,}(?=\d+%?\S*\p{L}))/u)?.[1] ?? 0);
      // "りんご4個": the count is stuck to the name.
      const stuck = it.qty === 1 && it.unitPrice === it.total ? it.description.match(/^(.*[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])\s?([2-9])(?:個|个|点|コ|件|개)$/u) : null;
      if (above && it.qty === 1 && Math.abs(above.qty * above.price - it.total) <= 2) Object.assign(it, { qty: above.qty, unitPrice: above.price });
      else if (stuck && it.total % Number(stuck[2]) === 0) Object.assign(it, { description: stuck[1], qty: Number(stuck[2]), unitPrice: it.total / Number(stuck[2]) });
      // "2 Soup  8.00  16.00", with no column that says where the quantity is.
      else if (lead > 1 && qtyAt < 0) {
        const nums = amounts(l).slice(-2);
        if (nums.length === 2 && (l.match(/\d\.\d{2}(?!\d)/g)?.length ?? 0) > 1 && lead * nums[0] === it.total) Object.assign(it, { qty: lead, unitPrice: nums[0], check: false });
      }
      above = null;
      leads.push(lead);
      it.description = fixSpelling(it.description.replaceAll(GLUE, " "));
      const kind = classifyItem(it.description, bill.categoryId);
      // A name we do not know, but the tax code beside it says what it is: 99 is a service, 1 to 24 are food.
      // "ROZUCOR 10 CAP" at a medical store is a strip of capsules, not something for the head.
      if (/\b(?:tabs?|caps?|tablets?|capsules?|syp|syrup|susp|inj(?:ection)?|drops?|oint(?:ment)?|sachets?|strips?)\b/i.test(it.description) && (/pharmacy/.test(bill.categoryId) || (hasHsn && /(?:\s|\|)(?:300[34]|2106)(?:\d{2}){0,2}(?=[\s|])/.test(l)) || denseRow(own[headerAt + 1 + n], lines[headerAt] ?? ""))) Object.assign(kind, { categoryId: "health-personal-care/pharmacy", kind: "consumable" });
      // Frames and lenses, by their tax code or by the shop: "Titan Dash Fsv" at Titan Eye+ is no watch.
      const glasses = (hasHsn && /(?:\s|\|)90(?:01|03|04)(?:\d{2}){0,2}(?=[\s|])/.test(l)) || (/\boptic\w*|\beye ?(?:wear|care)?\b|lenskart/i.test(merchant.value) && kind.categoryId.startsWith("shopping-fashion/"));
      if (glasses && !/watch|sun ?glass/i.test(it.description)) Object.assign(kind, { categoryId: "health-personal-care/medical", kind: "product" });
      const chapter = hasHsn && kind.kind === "other" ? Number(l.match(/(?:\s|\|)(\d{2})\d{2}(?:\d{2}){0,2}(?=[\s|])/)?.[1] ?? 0) : 0;
      if (chapter) kind.kind = chapter === 99 ? "service" : chapter <= 24 || [27, 30, 33, 34].includes(chapter) ? "consumable" : "product";
      const plan = /extended\s*warranty|warranty\s*(?:plan|pack|extension)|protection\s*plan|\bamc\b/i.test(it.description);
      if (plan) kind.kind = "service"; // a promise, not a thing to own
      else if (boughtCover) it.warrantyMonths = Number(w[1] ?? w[3]) * (/month/i.test(w[2] ?? w[4]) ? 1 : 12);
      // "Cash", "Change: Cash", "Tax Type", "Loyalty Points Redeemed": the bill speaking about itself, not a thing.
      if (/^\W*(?:\p{L}+\s+){0,2}(?:total|amt ?due|amount|balance|due|(?:vat|gst) ?inc\w*)\W*$/iu.test(it.description) && !FEE.test(it.description) && !TAX_ROW.test(l)) continue;
      // "Near metro station gate no 7", "Ticket No 633", "Ticket Price": a number of something, or the total itself.
      if (it.qty === 1 && /\b(?:gate|platform|ticket|seat|lane|plot|shop|house|flat|phone|mobile)\s*(?:no|number)\b[\W\d]*$|^\W*(?:ticket price\W*$|landmark\b)|\b(?:platform|gate) no\b|\s(?:no|id)\.?\s*(?::[\s\d-]*)?$/i.test(it.description)) continue;
      if (OWN_LINE.test(it.description) && !TAX_ROW.test(l) && !FEE.test(it.description) && !isThing(it.description)) continue;
      items.push({ ...it, ...kind });
    }
    // "2 Soup  17.00", "2 Steak  37.80", "1 Water  4.10": numbers that do not count up are quantities, not serials.
    const counts = leads.length === items.length && leads.every((q, i) => q > 0 && items[i].total % q === 0) && (leads.some((q, i) => i > 0 && q <= leads[i - 1]) || /^\W*(?:qty|quantity)\b/i.test(lines[headerAt] ?? ""));
    if (counts) for (const [i, it] of items.entries()) if (it.qty === 1 && it.unitPrice === it.total) Object.assign(it, { qty: leads[i], unitPrice: it.total / leads[i] });
    // "Warranty 1 Year on refrigerator" under the total: only for the thing it names, or the only thing on the bill.
    for (const l of summary) {
      const w = l.match(/warranty\s*[:\-]?\s*(\d+)\s*(year|yr|month)s?\b(.*)|(\d+)\s*(year|yr|month)s?\s*(?:\w+\s+)?warranty\b(.*)/i);
      if (!w || /extended|void|\bno\b|\bnot\b|\bif\b/i.test(l)) continue;
      const about = (w[3] ?? w[6] ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? [];
      const named = items.filter((i) => about.some((x) => i.description.toLowerCase().includes(x)));
      // "1 year on handset" names no row, but the phone is the thing that costs most of the bill.
      const main = /\b(?:handset|mobile|phone|device|laptop|unit)\b/i.test(w[3] ?? w[6] ?? "") ? items.filter((i) => i.total > items.reduce((a, x) => a + x.total, 0) / 2) : [];
      const on = named.length ? named : about.length ? main : items.length === 1 ? items : [];
      for (const i of on) if (i.kind === "product") i.warrantyMonths ||= Number(w[1] ?? w[4]) * (/month/i.test(w[2] ?? w[5]) ? 1 : 12);
    }
    // Delivery, service charge and packing printed under the subtotal are still rows on the bill.
    for (const l of summary) {
      if (!FEE.test(l) || TAX.test(l) || SUBTOTAL.test(l)) continue;
      const n = amountAfter(l, FEE);
      if (!n || n <= 0) continue;
      const description = tidy(l.replace(NUM, " ").replace(/[@%:+]/g, " ").replace(/\d/g, "").replace(/\(\s*\)/g, " ").replace(/ {2,}/g, " ")) || "Charges";
      items.push({ description, ...classifyItem(description), qty: 1, unit: "", unitPrice: n, total: n, serial: "", warrantyMonths: 0, check: false });
    }
  }

  // Nothing with a name and a label: see whether the numbers alone make a bill.
  const labelled = summary.filter((l) => (STRONG_TOTAL.test(l) || TOTAL.test(l)) && !SUBTOTAL.test(l)).map((l) => lastAmount(l) ?? 0).filter(Boolean);
  const proven = isUtility ? null : rowsByNumbers(lines, own);
  // With a labelled total, the numbers win only when they reach it and the rows read so far do not.
  const bare = proven && (labelled.length ? (labelled.includes(proven.total) || (subtotal === proven.total && items.every((i) => FEE.test(i.description)))) && proven.items.length > items.length && items.reduce((a, i) => a + i.total, 0) !== proven.total : !items.length || items.every((i) => i.check || i.qty === 1)) ? proven : null;
  if (bare) items.splice(0, items.length, ...bare.items.map((i, n) => ({ description: i.name || `Item ${n + 1} (name not clear)`, ...(i.name ? classifyItem(i.name, bill.categoryId) : { kind: "other" as const, categoryId: bill.categoryId || UNSORTED }), qty: i.qty, unit: "", unitPrice: i.price, total: i.total, serial: "", warrantyMonths: 0, check: false })), ...(subtotal === bare.total ? items.filter((i) => FEE.test(i.description)) : []));

  // --- does it add up? ---
  const charges = summary.filter((l) => FEE.test(l) && !TAX.test(l)).reduce((a, l) => a + (amountAfter(l, FEE) ?? 0), 0);
  // "Total  1549.00  154.90  1394.00" or rows of 899.00 less 89.90: that money is off the rows already, not to be taken off again.
  const net = items.reduce((a, i) => a + i.total, 0), gross = items.reduce((a, i) => a + Math.round(i.qty * i.unitPrice) + (i.tax ?? 0), 0);
  if (discount && net && (Math.abs(gross - net - discount) <= 100 || summary.some((l) => {
    const n = amounts(l), end = n.at(-1)!;
    return TOTAL.test(l) && n.length > 2 && n.some((a, i) => i < n.length - 1 && Math.abs(a - discount - end) <= 100) && Math.abs(net + roundOff - end) <= 100;
  }))) { discount = 0; certainty.discount = "missing"; }
  const taxInside = language !== "en" && currency !== "INR"; // shelf prices abroad mostly include the tax
  const sums = [subtotal ? (taxInside ? subtotal : subtotal - discount + tax + roundOff + charges) : 0, items.reduce((a, i) => a + i.total, 0) - discount + roundOff] as const;
  const dearest = Math.max(0, ...lines.filter((l) => DECIMAL.test(l) && !REFERENCE.test(l) && !PAID.test(l)).flatMap(amounts));
  const picked = pickTotal(summary, decimals, ...sums, tax, dearest);
  const idea = model?.(totalChoices(lines, withSign(tidyText, language, currency), decimals, picked, ...sums, tax), picked);
  // An amount that the bill itself calls a discount or a tax, and nowhere a total, is not what was paid.
  const parts = new Set(lines.slice(headerAt + 1).filter((l) => DISCOUNT.test(l) || /you saved|savings?\b/i.test(l) || (TAX.test(l) && !INCLUDED.test(l) && !TOTAL.test(l) && !STRONG_TOTAL.test(l))).flatMap(amounts));
  const believed = idea && picked.total !== idea.total && parts.has(idea.total) && !printed.includes(idea.total) && !sums.some((n) => Math.abs(n - idea.total) <= 5) ? undefined : idea;
  // The model's own idea, and it is not certain: fill it in, but as a guess, so that a second reading gets its chance.
  const unsure = !!believed && !believed.sure && believed.total !== picked.total;
  if (believed) Object.assign(picked, believed);
  if (finalOne && (picked.total === printed[0] || Math.abs(printed[0] - discount + tax + roundOff + extras - finalOne) <= 5) && Math.abs(picked.total - finalOne) > 100) Object.assign(picked, { total: finalOne, sure: true });
  // "Total 2234.70", "Round Off 0.30", "Net Payable 2235.00": the rounded one is paid.
  if (roundOff && printed.length > 1 && picked.total !== printed.at(-1) && Math.abs(picked.total + roundOff - printed.at(-1)!) <= 1) Object.assign(picked, { total: printed.at(-1)!, sure: true });
  // Rows that add up by themselves are often the sum before tax. The model may know the larger, final amount.
  const beforeTax = !!bare && (believed ?? picked).total > bare.total && (subtotal === bare.total || (!!believed && believed.total <= bare.total * 1.5));
  let total = bare && !beforeTax && !(finalOne && bare.total === printed[0]) ? bare.total : picked.total;
  // "Cash 1700.00, Change 15.00" and no total to be read: that may be the note that was handed over, so ask.
  const holding = lines.filter((l) => amounts(l).includes(total));
  const onlyHanded = holding.length > 0 && holding.every((l) => PAID.test(l)) && lines.some((l) => CHANGE.test(l) && (lastAmount(l) ?? 0) !== 0) && !printed.includes(total);
  if (total && onlyHanded) issues.push("The line with the total could not be read. This amount stands beside the payment, so please compare it with the bill.");
  if (total) certainty.total = onlyHanded || (unsure && total === believed?.total) ? "guess" : "labelled";
  if (decimals && subtotal % 100 === 0 && total && Math.abs(subtotal / 100 - total) <= 100) subtotal /= 100; // its point was lost
  // "10% OFF  89.90" or "Membership  89.90" under a shirt for 899.00, and 809.10 to pay: money off, whatever it is called.
  const rowsSum = items.reduce((a, i) => a + i.total, 0);
  const leads = (sum: number) => [sum + tax, sum].some((n) => Math.abs(n - discount + roundOff - total) <= 100);
  if (total && items.length > 1 && !leads(rowsSum)) {
    const k = items.findLastIndex((i, at) => at > 0 && i.qty === 1 && i.total > 100 && leads(rowsSum - 2 * i.total) && (at === items.length - 1 || MONEY_OFF.test(i.description)));
    if (k > 0) {
      discount += items[k].total;
      certainty.discount = "labelled";
      items.splice(k, 1);
    }
  }
  // By hand, "410" can be read as "40". When every row multiplies out and their sum has one digit more or less, it is the sum.
  const table = headerAt >= 0 && !isUtility ? penTable(lines.slice(headerAt + 1), own.slice(headerAt + 1)) : null;
  const written = table && table.length > 1 && table.every((r) => !r.options[0].cost) && table.some((r) => r.count > 1) ? table.reduce((a, r) => a + r.options[0].amount, 0) : 0;
  if (written && total % 100 === 0 && written % 100 === 0 && !tax && !discount && !extras && String(total).length !== String(written).length && oneSlip(String(total / 100), String(written / 100))) {
    issues.push(`The total looked like ${cash(total)}, but the rows add up to ${cash(written)}, so that is what we filled in.`);
    total = written;
    certainty.total = "guess";
  }
  // A row cannot cost far more than the whole bill. Either its decimal point was lost, or it is not a row.
  if (total) for (const i of [...items]) {
    if (i.total <= (total + discount) * 1.5 || !(picked.sure || (decimals && i.total % 100 === 0))) continue;
    if (i.total % 100_00 === 0 || i.total / 100 <= total) Object.assign(i, { total: Math.round(i.total / 100), unitPrice: Math.round(i.unitPrice / 100), check: i.check || i.total / 100 > total });
    if (i.total > (total + discount) * 1.5) items.splice(items.indexOf(i), 1);
  }
  // Tax printed among the rows is tax when the rest and the tax make up the total.
  const taxRows = items.filter((i) => TAX_ROW.test(i.description));
  const rowTax = taxRows.reduce((a, i) => a + i.total, 0);
  if (rowTax && !tax && Math.abs(items.reduce((a, i) => a + i.total, 0) - discount + roundOff - total) <= 100) [tax, certainty.tax] = [rowTax, "labelled"];
  if (tax === rowTax) for (const i of taxRows) items.splice(items.indexOf(i), 1);
  // These helped to find the total, but nobody bought a "Total Qty".
  for (const i of [...items]) if (SUMMING_UP.test(i.description)) items.splice(items.indexOf(i), 1);
  // A ticket names people, ages, seats and platforms: "Ashwini M.  24". Only its charges are rows, and only when they
  // lead to what was paid. Otherwise the total alone says it all.
  if (items.length && JOURNEY.filter((re) => re.test(english)).length > 1) {
    for (const i of [...items]) if (!CHARGE.test(i.description) || /\d\s*%\s*(?:refund|of total)|\bif the\b/i.test(i.description)) items.splice(items.indexOf(i), 1);
    const sum = items.reduce((a, i) => a + i.total, 0);
    if (total && ![sum, sum - discount, sum + tax, sum - discount + tax].some((n) => Math.abs(n + roundOff - total) <= 100)) items.length = 0;
  }
  if (headerAt >= 0 && /gst|tax|tart|vat/i.test(lines[headerAt])) {
    let at = 0;
    for (const g of own.slice(headerAt + 1).map(gstRow)) {
      if (!g) continue;
      const k = items.findIndex((i, n) => n >= at && Math.abs(i.total - g.total) <= 1);
      if (k < 0) items.splice(at++, 0, { ...g, tax: Math.max(0, g.total - Math.round(g.qty * g.unitPrice)), ...classifyItem(g.description, bill.categoryId), unit: "", serial: "", warrantyMonths: 0 });
      else {
        if (items[k].check || (items[k].qty === 1 && g.qty > 1)) Object.assign(items[k], { qty: g.qty, unitPrice: g.unitPrice, tax: Math.max(0, g.total - Math.round(g.qty * g.unitPrice)), check: false });
        at = k + 1;
      }
    }
  }
  // Some rows were left out for a rate or quantity that could not be read, though their amounts complete the total.
  const odd = (i: ExtractedItem) => i.check || (i.qty >= 10 && i.qty * 100 > i.unitPrice && Number.isInteger(i.qty) && i.unitPrice % 100 === 0 && own.some((l) => l.startsWith(i.description) && l.slice(i.description.length).trim().split(/\s+/).length === 2)); // "40  120": 40 is the rate, and the quantity was not read
  const pen = total && headerAt >= 0 && !isUtility && (items.some(odd) || (table ?? []).some((r) => r.count > 1 && r.count < 100 && !r.rate && items.some((i) => i.qty === 1 && i.total === r.options[0].amount)) || items.reduce((a, i) => a + i.total, 0) !== total) ? table && rowsToTotal(table, total) : null;
  if (pen && pen.length >= items.length) {
    const left = [...items];
    items.splice(0, items.length, ...pen.map((r) => {
      const at = left.findIndex((i) => i.total === r.total && i.qty * i.unitPrice === i.total && i.description === r.description && !odd(i) && !(i.qty === 1 && r.qty > 1));
      return at >= 0 ? left.splice(at, 1)[0] : { ...r, ...classifyItem(r.description, bill.categoryId), unit: "", serial: "", warrantyMonths: 0 };
    }));
  }
  const itemSum = items.reduce((a, i) => a + i.total, 0);
  // The rows make the total as they stand. Then a discount or tax printed below is inside them already, or was misread.
  if (total && items.length && Math.abs(itemSum + roundOff - total) <= 100) {
    if (discount && ![itemSum - discount, itemSum - discount + tax].some((n) => Math.abs(n + roundOff - total) <= 100)) [discount, certainty.discount] = [0, "missing"];
  } else if (total && discount >= total && ![itemSum - discount, itemSum - discount + tax].some((n) => Math.abs(n + roundOff - total) <= 100)) [discount, certainty.discount] = [0, "missing"];
  const near = (a: number, b: number) => Math.abs(a - b) <= 100; // within ₹1, for rounding
  // Rows written in whole rupees under a total with paise: each may be half a rupee off.
  const rounded = total % 100 !== 0 && items.length > 2 && items.every((i) => i.total % 100 === 0) && Math.abs(itemSum - discount + roundOff - total) <= items.length * 50;
  const adds = (t: number) =>
    (rounded && t === total) ||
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
  // The word "Total" was not readable, but the last row is the sum of the rows over it, with or without a tax printed below.
  if (!total && items.length > 1) {
    const over = (k: number) => items[k].total - items.slice(0, k).reduce((a, i) => a + i.total, 0);
    const taxed = (gap: number) => gap > 100 && lines.some((l) => TAX.test(l) && amounts(l).some((n) => Math.abs(n - gap) <= 2));
    const at = items.findIndex((i, k) => k > 0 && i.qty === 1 && (taxed(over(k)) || (Math.abs(over(k)) <= 2 && k > 1)));
    if (at > 0) {
      [total, certainty.total] = [items[at].total, "guess"];
      if (taxed(over(at)) && !tax) tax = over(at);
      items.splice(at);
    }
  }
  // No word for the total, but outside the rows stands what they add up to, or that rounded to the rupee.
  if (!total && items.length && itemSum > 0 && items.every((i) => !i.check)) {
    const rest = lines.filter((l, i) => i > headerAt && !denseRow(own[i] ?? l, lines[headerAt] ?? "") && !(items.length === 1 && l.includes(items[0].description))).flatMap(amounts);
    const paid = [itemSum, itemSum - discount + tax].flatMap((sum) => rest.filter((n) => n % 100 === 0 && Math.abs(n - sum) <= 100 || n === sum))[0];
    if (paid) [total, certainty.total] = [paid, items.length > 1 ? "labelled" : "guess"];
  }
  const largest = Math.max(0, ...lines.filter((l) => DECIMAL.test(l) && !REFERENCE.test(l)).flatMap(amounts));
  if (!total && items.length) {
    // Only offer the sum when every row checks out. A wrong total is worse than an empty box.
    if (largest > (itemSum + tax) * 1.05 || items.some((i) => i.check || !hasWord(i.description) || (engine === "ocr" && !decimals && i.total < 10_00))) issues.push("No printed total was found, and some rows are unclear, so the amount is left empty.");
    else {
      total = itemSum - discount + tax + roundOff;
      certainty.total = "guess";
      issues.push("No printed total was found. This one is the sum of the rows.");
    }
  }
  if (items.some((i) => i.check)) issues.push("On the marked rows, quantity × price does not equal the row total.");
  if (guessed && currency) issues.push(`The currency is not printed clearly. ${currency} is our guess from the language or the place, so please check it.`);
  if (!currency && language !== "en") issues.push("The currency was not clear, so your main one is filled in. Please check it.");
  if (language !== "en" && subtotal && total && subtotal !== total && Math.abs(subtotal - discount + tax + roundOff + charges - total) > 5) subtotal = 0; // a row of the tax table, not a subtotal
  if (bare?.items.some((i) => !i.name)) issues.push(`Some item names could not be read, but the numbers were: each quantity times its rate${beforeTax ? " is" : ", and the total, are"} right. Please type in the names.`);
  if (!merchant.value) issues.push("The shop or provider name was not clear.");
  const part = !date && engine === "ocr" ? lines.map(findPartDate).find(Boolean) : null;
  if (part?.date) [date, certainty.date] = [part.date, "guess"];
  if (!date) issues.push(part ? "The year of the date could not be read. Please pick it below the date." : "No date was found.");
  if (!total) issues.push("No total was found. Please type it in.");
  // "Total 2,450.00" and under it "Net Payable 2,200.00": if we did not take the final one, say so.
  const final = summary.filter((l) => /^\W*(?:grand\s*total|nett?\s*(?:payable|amount|amt|total)|(?:total\s*)?amount\s*(?:payable|due|paid)|total\s*(?:payable|paid))\b/i.test(l) && !WITHOUT_TAX.test(l) && !TAX.test(l)).map((l) => lastAmount(l) ?? 0).filter((n) => n > 0).at(-1);
  if (final && total && Math.abs(final - total) > 100) issues.push(`The bill also shows ${cash(final)} as the final amount, and ${cash(total)} is filled in. Please check which one you paid.`);

  // A name we cannot file may be misread: "लेनर वेमेन्" is filed as what it most likely was, "लेबर पेमेंट". The name itself stays.
  const topic = language === "hi" ? topicOf(text) : "";
  if (language === "hi") for (const i of items) {
    if (i.categoryId !== UNSORTED) continue;
    const maybe = suggestSpelling(i.description, topic);
    if (maybe.length === 1) Object.assign(i, classifyItem(maybe[0]));
  }
  let categoryId = bill.categoryId;
  if (items.length && (!categoryId || !categoryId.includes("/"))) {
    // No clue from the shop: use the category most of the money went to.
    const by = new Map<string, number>();
    for (const i of items) by.set(i.categoryId, (by.get(i.categoryId) ?? 0) + i.total);
    const [most, sum] = [...by].sort((a, b) => b[1] - a[1])[0];
    categoryId = most;
    // Things we could not file go with the rest when most of the bill is one kind, unless that would put them in Products.
    if (sum > items.reduce((a, i) => a + i.total, 0) / 2 && !isKept(most)) for (const i of items) if (i.categoryId === UNSORTED) i.categoryId = most;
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
  // "UPI 30,000 / Card 40,000 / Cash 30,000" is a split payment only when the parts make up the total.
  const tenders = lines.flatMap((l) => {
    const method = pay.find(([, re]) => re.test(l))?.[0] ?? (/\bcheque\b/i.test(l) ? "Cheque" : /\bwallet\b/i.test(l) ? "Wallet" : /(?:^|by\s|via\s)\W*(?:credit|debit)\b/i.test(l) ? "Card" : "");
    const amount = method && !CHANGE.test(l) && !DISCOUNT.test(l) && !REFERENCE.test(l) && !STRONG_TOTAL.test(l) ? lastAmount(l) : 0;
    return amount && amount > 0 ? [{ method, amount, date: findDate(l) || date }] : [];
  });
  const changeBack = amountOn(CHANGE);
  const inCash = tenders.find((p) => p.method === "Cash");
  if (inCash && changeBack < inCash.amount && tenders.reduce((a, p) => a + p.amount, 0) - changeBack === total) inCash.amount -= changeBack;
  const payments = tenders.length > 1 && tenders.reduce((a, p) => a + p.amount, 0) === total ? tenders : undefined;
  const totals = lines.filter((l) => (STRONG_TOTAL.test(l) || TOTAL.test(l)) && !NOT_TOTAL.test(l) && !SUBTOTAL.test(l) && lastAmount(l)).length;
  if (!refund && numbers.size + (invoiceNo && !numbers.has(invoiceNo) ? 1 : 0) > 1 && totals >= numbers.size) issues.unshift(`This file seems to hold ${numbers.size} separate bills (${[...numbers].slice(0, 5).join(", ")}). Only one is filled in here, so add the others separately.`);
  const problem = english.match(/^\W*(?:problem|complaint|fault|issue|defect)\s*(?:reported)?\s*[:\-]\s*(.{3,120}?)(?:\s{3,}.*)?$/im)?.[1].trim() ?? "";
  const cover = english.match(/warranty\s+(?:on|for|of)\s+([a-z][a-z &]{2,40}?)\s*[:\-]?\s*(\d{1,3})\s*(month|year|yr)/i) ?? null;
  const repairWarranty = cover ? { months: Number(cover[2]) * (/month/i.test(cover[3]) ? 1 : 12), covers: tidy(cover[1]) } : undefined;
  return {
    refund, refundFor, corrects, paid, payments, problem, repairWarranty,
    engine, text: original, language, currency, merchant: shop, gstin: text.match(GSTIN)?.[0] ?? "", invoiceNo, date, ...(part && !date && { dayMonth: part.dayMonth }), dueDate, period,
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
