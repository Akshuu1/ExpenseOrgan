import { categoryName, groupOf } from "./categories";
import { addDays, addMonths, endOfMonth, makeDate, MONTHS, pretty, startOfMonth, startOfWeek, today } from "./dates";
import { money, toPaise } from "./money";
import { allCategories, type State } from "./store";
import type { Transaction, TxType } from "./types";

// "Electricity bills from October" -> words: [electricity], from: 1 Oct, to: 31 Oct.
// A small rule-based reader. The UI shows what was understood, so it is never a black box.

export type Query = { words: string[]; type?: TxType; min?: number; max?: number; from?: string; to?: string; latest: boolean; chips: string[] };

const NOISE = new Set("a an the my me all any show find list of in on at for from to and with bill bills invoice invoices receipt receipts record records transaction transactions spending spend spent expense expenses rs inr did i how much was were is last latest recent".split(" "));
const TYPE_WORDS: Record<string, TxType> = { purchase: "purchase", purchases: "purchase", refund: "refund", refunds: "refund", credit: "credit", credits: "credit" };

export function parseQuery(input: string, now = today()): Query {
  let q = ` ${input.toLowerCase().replace(/[?!"“”]/g, " ")} `;
  const out: Query = { words: [], latest: false, chips: [] };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = q.match(re);
    if (m) {
      q = q.replace(m[0], " ");
      fn(m);
    }
  };
  const amt = (n: string, k?: string) => toPaise(n) * (k === "k" ? 1000 : k?.startsWith("l") ? 100000 : 1);
  const N = "(?:₹|rs\\.?|inr)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|lakhs?|l)?\\b";
  const range = (from: string, to: string, chip: string) => {
    out.from = from;
    out.to = to;
    out.chips.push(chip);
  };

  take(new RegExp(`between\\s+${N}\\s+(?:and|to|-)\\s+${N}`), (m) => {
    out.min = amt(m[1], m[2]);
    out.max = amt(m[3], m[4]);
    out.chips.push(`${money(out.min)} to ${money(out.max)}`);
  });
  take(new RegExp(`(?:above|over|more than|greater than|>=?)\\s*${N}`), (m) => out.chips.push(`${money((out.min = amt(m[1], m[2])))} or more`));
  take(new RegExp(`(?:below|under|less than|upto|up to|<=?)\\s*${N}`), (m) => out.chips.push(`${money((out.max = amt(m[1], m[2])))} or less`));

  take(/\btoday\b/, () => range(now, now, "Today"));
  take(/\byesterday\b/, () => range(addDays(now, -1), addDays(now, -1), "Yesterday"));
  take(/\bthis week\b/, () => range(startOfWeek(now), now, "This week"));
  take(/\blast week\b/, () => range(addDays(startOfWeek(now), -7), addDays(startOfWeek(now), -1), "Last week"));
  take(/\bthis month\b/, () => range(startOfMonth(now), endOfMonth(now), "This month"));
  take(/\blast month\b/, () => range(addMonths(startOfMonth(now), -1), addDays(startOfMonth(now), -1), "Last month"));
  take(/\bthis year\b/, () => range(`${now.slice(0, 4)}-01-01`, `${now.slice(0, 4)}-12-31`, "This year"));
  take(/\blast year\b/, () => range(`${+now.slice(0, 4) - 1}-01-01`, `${+now.slice(0, 4) - 1}-12-31`, "Last year"));
  take(/\blast (\d+) (day|month)s?\b/, (m) => range(m[2] === "day" ? addDays(now, -Number(m[1])) : addMonths(now, -Number(m[1])), now, `Last ${m[1]} ${m[2]}s`));
  // "may" is only a month after "in/from/of" or before a year, so "may" inside other text is left alone
  take(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?<=(?:in|from|of) )may|may(?= \d{4}))\b\s*(\d{4})?/, (m) => {
    const month = MONTHS.findIndex((x) => m[1].startsWith(x.toLowerCase())) + 1;
    let y = Number(m[2] ?? now.slice(0, 4));
    if (!m[2] && makeDate(y, month, 1) > now) y--; // "October" said in March means last October
    const first = makeDate(y, month, 1);
    range(first, endOfMonth(first), `${MONTHS[month - 1]} ${y}`);
  });
  take(/(?<=\s)(?:in |from )?(20\d\d)(?=\s)/, (m) => { if (!out.from) range(`${m[1]}-01-01`, `${m[1]}-12-31`, m[1]); });
  take(/\b(?:my )?(?:last|latest|most recent)\b/, () => {
    out.latest = true;
    out.chips.push("Most recent one");
  });

  for (const part of q.split(/[^\p{L}\p{N}&/.-]+/u)) {
    const w = part.replace(/^[.-]+|[.-]+$/g, "");
    if (!w) continue;
    if (TYPE_WORDS[w]) {
      out.type = TYPE_WORDS[w];
      out.chips.push(`${out.type[0].toUpperCase()}${out.type.slice(1)}s`);
    } else if (!NOISE.has(w)) out.words.push(w);
  }
  return out;
}

/** Text a transaction can be found by, including its rows and the products bought on it. */
function haystack(s: State, t: Transaction): string {
  const cats = allCategories(s);
  const its = s.items.filter((i) => i.transactionId === t.id);
  const products = s.products.filter((p) => p.transactionId === t.id);
  const repaired = s.repairs.filter((r) => r.transactionId === t.id).map((r) => s.products.find((p) => p.id === r.productId));
  const cat = (id: string) => `${categoryName(cats, id)} ${groupOf(cats, id).name}`;
  return [
    t.title, t.merchant, t.invoiceNo, String(t.total / 100), t.notes, t.payMethod, cat(t.categoryId),
    ...its.map((i) => `${i.description} ${cat(i.categoryId)}`),
    ...[...products, ...repaired].map((p) => (p ? `${p.name} ${p.brand} ${p.model} ${p.serial} ${cat(p.categoryId)}` : "")),
  ].join(" ").toLowerCase();
}

const wordMatch = (hay: string, w: string) => {
  const stem = w.length > 3 ? w.replace(/(ies|y|es|s)$/, "") : w;
  const safe = (stem.length > 2 ? stem : w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Two-letter words like "AC" must match whole, or they would hit "accessories".
  return new RegExp(`(^|[^\\p{L}\\p{N}])${safe}${w.length <= 2 ? "(?![\\p{L}\\p{N}])" : ""}`, "u").test(hay);
};

export function runQuery(s: State, q: Query, rows = s.transactions): Transaction[] {
  const hits = rows
    .filter((t) => (!q.type || t.type === q.type) && (q.min === undefined || t.total >= q.min) && (q.max === undefined || t.total <= q.max) && (!q.from || t.date >= q.from) && (!q.to || t.date <= q.to))
    .filter((t) => {
      if (!q.words.length) return true;
      const hay = haystack(s, t);
      return q.words.every((w) => wordMatch(hay, w));
    })
    .sort(newestFirst);
  return q.latest ? hits.slice(0, 1) : hits;
}

export const newestFirst = (a: Transaction, b: Transaction) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
export const chipFor = (from: string, to: string) => (from && to ? `${pretty(from)} to ${pretty(to)}` : from ? `From ${pretty(from)}` : `Until ${pretty(to)}`);
