export const CURRENCIES = [
  "INR", "USD", "EUR", "GBP", "AED", "SGD", // the ones most people here need come first
  "ARS", "AUD", "BDT", "BGN", "BHD", "BRL", "CAD", "CHF", "CLP", "CNY", "COP", "CZK", "DKK", "EGP", "HKD", "HUF", "IDR", "ILS", "JOD", "JPY", "KES", "KRW", "KWD", "LKR",
  "MAD", "MXN", "MYR", "NGN", "NOK", "NPR", "NZD", "OMR", "PEN", "PHP", "PKR", "PLN", "QAR", "RON", "RUB", "SAR", "SEK", "THB", "TRY", "TWD", "UAH", "VND", "ZAR",
];
const names = new Intl.DisplayNames("en", { type: "currency" });
const format = (currency: string, currencyDisplay: "symbol" | "narrowSymbol", digits: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, currencyDisplay, ...digits });
const symbolIn = (f: Intl.NumberFormat) => f.formatToParts(0).find((p) => p.type === "currency")!.value;
/** "CA$" is clearer than "$", but "zł" is clearer than "PLN": use the short sign only when the usual one is just the code. */
const display = new Map(CURRENCIES.map((c) => [c, symbolIn(format(c, "symbol")) === c ? "narrowSymbol" : "symbol"] as const));
/** These would show a bare "$", which reads as US dollars. */
const DOLLARS: Record<string, string> = { SGD: "S$", ARS: "AR$", CLP: "CL$", COP: "CO$" };
/** "₹", "€", "zł". A few currencies, such as AED, are written with their code. */
export const symbolOf = (currency: string) => DOLLARS[currency] ?? symbolIn(format(currency, display.get(currency) ?? "symbol"));
/** For pickers: [["INR", "₹ Indian Rupee (INR)"], ...] */
export const CURRENCY_CHOICES = CURRENCIES.map((c) => [c, symbolOf(c) === c ? `${c} ${names.of(c)}` : `${symbolOf(c)} ${names.of(c)} (${c})`] as const);

/** Turn what someone typed or a bill printed ("₹1,23,456.50") into paise. NaN if it is not a number. */
export function toPaise(text: string | number): number {
  if (typeof text === "number") return Math.round(text * 100);
  // Indian grouping never ends in two digits, so a typed "29,96" can only mean 29.96.
  // In "1.234,56" the dots only group the digits, as in most of Europe.
  const plain = text.trim().replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+,\d{1,2}(?!\d)/, (x) => x.replaceAll(".", "").replace(",", "."));
  const clean = plain.replace(/^(\D*\d+),(\d{2})(\D*)$/, "$1.$2$3").replace(/rs\.?|\b[A-Z]{3}\b|inr|[\p{Sc},\s]/giu, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(clean)) return NaN;
  return Math.round(Number(clean) * 100);
}

/** Paise to a plain editable string: 123450 -> "1234.50", 120000 -> "1200". */
export function toInput(paise: number): string {
  if (!paise) return "";
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function money(paise: number, currency = "INR", whole = false): string {
  return format(currency, display.get(currency) ?? "symbol", {
    minimumFractionDigits: whole || paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100).replace("$", (s) => (DOLLARS[currency] ? DOLLARS[currency] : s));
}

/** Split an amount in proportion to weights so the parts always add back to the exact total. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map((_, i) => (i === 0 ? total : 0));
  let used = 0;
  let seen = 0;
  return weights.map((w) => {
    seen += w;
    const upTo = Math.round((total * seen) / sum);
    const part = upTo - used;
    used = upTo;
    return part;
  });
}
