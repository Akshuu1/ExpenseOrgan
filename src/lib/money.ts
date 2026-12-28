export const CURRENCIES = [
  "INR", "USD", "EUR", "GBP", "AED", "SGD", // the ones most people here need come first
  "ARS", "AUD", "BDT", "BGN", "BHD", "BRL", "CAD", "CHF", "CLP", "CNY", "COP", "CZK", "DKK", "EGP", "HKD", "HUF", "IDR", "ILS", "JOD", "JPY", "KES", "KRW", "KWD", "LKR",
  "MAD", "MXN", "MYR", "NGN", "NOK", "NPR", "NZD", "OMR", "PEN", "PHP", "PKR", "PLN", "QAR", "RON", "RUB", "SAR", "SEK", "THB", "TRY", "TWD", "UAH", "VND", "ZAR",
];
const names = new Intl.DisplayNames("en", { type: "currency" });
/** For pickers: [["INR", "INR, Indian Rupee"], ...] */
export const CURRENCY_CHOICES = CURRENCIES.map((c) => [c, `${c}, ${names.of(c)}`] as const);

/** Turn what someone typed or a bill printed ("₹1,23,456.50") into paise. NaN if it is not a number. */
export function toPaise(text: string | number): number {
  if (typeof text === "number") return Math.round(text * 100);
  // Indian grouping never ends in two digits, so a typed "29,96" can only mean 29.96.
  const clean = text.trim().replace(/^(\D*\d+),(\d{2})(\D*)$/, "$1.$2$3").replace(/rs\.?|\b[A-Z]{3}\b|inr|[\p{Sc},\s]/giu, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(clean)) return NaN;
  return Math.round(Number(clean) * 100);
}

/** Paise to a plain editable string: 123450 -> "1234.50", 120000 -> "1200". */
export function toInput(paise: number): string {
  if (!paise) return "";
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

export function money(paise: number, currency = "INR", whole = false): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: whole || paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100);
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
