import { LANGUAGES, plain } from "./words";

// Finds the currency a bill was printed in. The one with the most mentions wins, because
// a single "£" is often just a misread "E".

const near = (sign: string) => new RegExp(`(?<![\\p{L}])(?:${sign})\\s?-?\\d|\\d\\s?(?:${sign})(?![\\p{L}])`, "gu");
const SIGNS: [string, RegExp][] = [
  ["INR", /₹|\bRs\.?\s?\d|\bINR\b|\bre?[1l]?ps\b|रु\.?|रुपये|ரூ\.?|రూ\.?|ರೂ\.?|രൂ|રૂ\.?/giu],
  ["EUR", /€|\bEUR\b|\bEuros?\b/g], ["GBP", /£\s?\d|\bGBP\b/g], ["USD", /\bUSD?\b\s?\$?/g],
  ["SGD", /\bSGD\b|S\$\s?\d/g], ["HKD", /\bHKD\b|HK\$/g], ["TWD", /\bNTD?\b\$?|NT\$|\bTWD\b/g], ["AUD", /\bAUD\b|A\$/g], ["CAD", /\bCAD\b|C\$/g], ["NZD", /\bNZD\b|NZ\$/g], ["BRL", /R\$|\bBRL\b/g], ["MXN", /\bMXN\b|\bM\.N\./g],
  ["MYR", /\bRM\s?\d|\bMYR\b|\(RM\)/g], ["IDR", /\bRp\.?\s?\d|\bIDR\b/gi], ["PHP", /₱|\bPHP\b/g], ["THB", /฿|บาท|\bTHB\b/g], ["VND", /₫|\bVN[DĐ]\b|\d\s?đ/gi],
  ["JPY", /円|\bJPY\b/g], ["KRW", /₩|\d\s?원|\bKRW\b/g], ["CNY", /\bCNY\b|\bRMB\b|人民币/g],
  ["AED", /\bAED\b|\bDhs?\.?\s?\d|د\.إ|درهم/g], ["SAR", /ر\.س|﷼|ريال|\bSAR\b|\bSR\s?\d/g], ["QAR", /ر\.ق|\bQAR\b/g], ["KWD", /د\.ك|\bKWD\b|\bKD\s?\d/g], ["BHD", near("د\\.ب|BHD|BD")], ["OMR", /ر\.ع|\bOMR\b/g], ["EGP", /ج\.م|جنيه|\bEGP\b/g], ["JOD", /د\.أ|\bJOD\b|\bJD\s?\d/g], ["MAD", near("MAD|DH")],
  ["PLN", /z[łl]\b|\bPLN\b/gi], ["CZK", /Kč|\bCZK\b/g], ["HUF", near("Ft|HUF")], ["RON", near("lei|LEI|RON")], ["BGN", near("лв\\.?|BGN")], ["TRY", /₺|\bTRY\s?\d|\d\s?(?:TL|TRY)\b/g], ["RUB", /₽|руб|\bRUB\b/gi], ["UAH", /₴|грн|\bUAH\b/gi],
  ["CHF", /\bCHF\b|\bSFr\.?\s?\d/g], ["SEK", /\bSEK\b/g], ["NOK", /\bNOK\b/g], ["DKK", /\bDKK\b/g], ["ILS", /₪|ש"ח|\bILS\b|\bNIS\b/g],
  ["BDT", /৳|টাকা|\bBDT\b|\bTk\.?\s?\d/g], ["LKR", /\bLKR\b/g], ["NPR", /\bNPR\b/g], ["PKR", /\bPKR\b/g], ["NGN", /₦|\bNGN\b/g], ["KES", /\bKES\b|\bKSh\.?/gi], ["ZAR", /\bZAR\b/g], ["PEN", /\bPEN\b|S\/\.?\s?\d/g], ["COP", /\bCOP\b/g], ["CLP", /\bCLP\b/g], ["ARS", /\bARS\b/g],
];

/** "$" alone is used in many countries; the address or the tax number says which. */
const DOLLARS: [string, RegExp][] = [
  ["MXN", /mexico|\bC\.?D\.?M\.?X\b|\bR\.?F\.?C\b/i], ["COP", /colombia|bogota|medellin|\bNIT\b/i], ["CLP", /\bchile\b|santiago|\bR\.?U\.?T\b/i], ["ARS", /argentina|buenos aires|\bCUIT\b/i],
  ["AUD", /australia|\bABN\b|sydney|melbourne|\bNSW\b/i], ["NZD", /new zealand|auckland/i], ["CAD", /canada|\bHST\b|\bPST\b|ontario|toronto|quebec|\bTVQ\b/i], ["SGD", /singapore/i], ["HKD", /hong ?kong|香港/i], ["TWD", /taiwan|統一編號|統編/i],
];

/** A bill in English with no currency on it at all: the city is a hint, and the person is asked to check. */
const GULF: [string, RegExp][] = [["AED", /\b(dubai|abu dhabi|sharjah)\b/i], ["SAR", /\b(riyadh|jeddah|dammam)\b/i], ["QAR", /\bdoha\b/i]];

const INDONESIAN = /\b(indonesia|jakarta|bandung|surabaya|kembali|tunai|pajak|pb1|nasi|ayam|goreng|kopi|susu|es teh|roti|bakso|mie|go-?pay|ovo|bca|mandiri|bri)\b/i;
/** "72.000" is seventy-two thousand when several amounts look like that and none on the bill has cents. */
export const pointsAreThousands = (text: string) => (text.match(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.,])/g)?.length ?? 0) > 1 && !/\d[.,]\d{2}(?![\d.]|\s*%|\s*items?\b)/i.test(text);

export function findCurrency(text: string, language = ""): { code: string; guess: boolean } {
  const sure = (code: string) => ({ code, guess: false });
  const flat = plain(text);
  if (/\b(CGST|SGST|IGST|GSTIN|FSSAI)\b/i.test(text)) return sure("INR");
  if (/\bSDN\.?\s*BHD\b/i.test(text)) return sure("MYR"); // the Malaysian "Pvt Ltd"
  // The code in letters breaks a tie: next to "TOTAL AED", a single "€" is a misread scrap.
  const [best, seen] = SIGNS.map(([code, re]) => [code, (text.match(re)?.length ?? 0) + (new RegExp(`\\b${code}\\b`).test(text) ? 0.5 : 0)] as const).reduce((a, b) => (b[1] > a[1] ? b : a));
  if (seen && best === "INR") return sure(/pakistan|karachi|lahore|islamabad/i.test(flat) ? "PKR" : /sri lanka|colombo/i.test(flat) ? "LKR" : /nepal|kathmandu/i.test(flat) ? "NPR" : "INR");
  const dollars = text.match(/\$\s?\d|\d\s?\$/g)?.length ?? 0;
  if (seen && seen >= dollars) return sure(best);
  if (dollars) {
    const place = DOLLARS.find(([, re]) => re.test(flat));
    if (place) return sure(place[0]);
    if (dollars > 1) return { code: "USD", guess: language !== "" && language !== "en" };
  }
  const usual = LANGUAGES[language]?.currency ?? "";
  if (usual === "INR") return sure("INR"); // a "¥" on a Hindi bill is a misread ₹
  if (/[¥￥]/.test(text) && (/[\u3040-\u30ff\u3400-\u9fff]|\b(japan|tokyo|osaka|kyoto|china|beijing|shanghai)\b/i.test(text) || (language && language !== "en"))) return language[0] === "z" ? sure("CNY") : { code: "JPY", guess: language !== "ja" };
  if (language[0] === "z" && /元/.test(text)) return sure(/統一|臺|台灣|統編/.test(text) ? "TWD" : "CNY");
  if (/\d\s?kr\b|\bkr\.?\s?\d/i.test(text)) return sure(language === "sv" ? "SEK" : /\bmva\b|norge|oslo/i.test(flat) ? "NOK" : "DKK");
  if ((text.match(/\bR\s?\d[\d\s]*\.\d{2}\b/g)?.length ?? 0) > 1) return sure("ZAR");
  // Malay and Indonesian look alike, but only rupiah are written "23.000", with no cents anywhere.
  if ((language === "ms" || !usual || language === "en") && pointsAreThousands(text) && (language === "ms" || INDONESIAN.test(flat))) return { code: "IDR", guess: true };
  const city = usual ? undefined : GULF.find(([, re]) => re.test(flat));
  return { code: city?.[0] ?? usual, guess: !!city || usual !== "" };
}

/** Prices in these are whole numbers, and a point separates thousands: "Rp 25.000". */
export const WHOLE = new Set(["IDR", "VND", "CLP", "COP", "KRW", "JPY", "HUF"]);
/** Three digits after the point: "KD 1.250". */
export const THOUSANDTHS = new Set(["KWD", "BHD", "OMR", "JOD"]);

const SIGN = "[\\p{Sc}]|EUR|USD|GBP|HK\\$|NT\\$|S\\$|R\\$|RM|MYR|Rp\\.?|IDR|THB|บาท|VN[DĐ]|đ|円|元|원|KRW|JPY|CNY|RMB|AED|Dhs?\\.?|SAR|SR|QAR|KWD|KD|BHD|OMR|EGP|MAD|DH|د\\.إ|ر\\.س|ر\\.ق|د\\.ك|ر\\.ع|ج\\.م|ريال|درهم|جنيه|zł|zl|PLN|Kč|CZK|Ft|HUF|lei|LEI|RON|лв\\.?|TL|TRY|руб\\.?|р\\.|RUB|грн\\.?|UAH|CHF|kr\\.?|SEK|NOK|DKK|ש\"ח|টাকা|Tk\\.?|रु\\.?|ரூ\\.?";
const BEFORE = new RegExp(`(?<![\\p{L}])(?<!\\bSDN\\.? ?)(?:${SIGN})[^\\S\\n]?(?=-?\\d)`, "gu");
const AFTER = new RegExp(`(?<=\\d)[ ]?(?:${SIGN})(?![\\p{L}])`, "gu");
/** Take the currency signs off the amounts, once we know which it is. The BHD of "Sdn Bhd" is no money. */
export const dropSigns = (text: string) => text
  // "kg  EUR/kg  EUR" is a line of column names above the weight and price, not a row of its own.
  .replace(/^[^\S\n]*kg\s+\S{1,3}\/kg(?:[^\S\n]+\S{1,3})?[^\S\n]*\n(\s*\d+[.,]\d{3})(?=\s)/gim, "$1 kg")
  .replace(BEFORE, "").replace(AFTER, "");
