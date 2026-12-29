import { allCategoryIds, UNSORTED } from "./categories";
import { isKnownWord } from "./classifier";
import type { Category, Item, Transaction } from "./types";

// What the user taught us. Nothing extra is stored: a category picked by hand carries the time it was picked
// (`chosenAt`), and the saved bills themselves are the memory. Delete the bill, or pick again, and it changes with them.

type Saved = { transactions: Transaction[]; items: Item[]; categories: Category[] };

const UNITS = /(?<![\p{L}\p{M}])(?:kgs?|gms?|grams?|g|ml|l|ltrs?|lit(?:re|er)s?|pcs?|pieces?|nos?|pack|packet|pkt|किलो|ग्राम|लीटर|नग|पीस|पैकेट)(?![\p{L}\p{M}])/gu;
/** "Fevicol 1kg" and "FEVICOL  500 g" are the same thing to file. */
export const nameKey = (s: string) => s.toLowerCase().normalize("NFC").replace(/\d+(?:[.,]\d+)*/g, " ").replace(UNITS, " ").replace(/[^\p{L}\p{M}]+/gu, " ").trim();
const NO_NAME = /^Item \d+ \(name not clear\)$/;

/** How many letters must change to turn one name into the other. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1));
    row = next;
  }
  return row[b.length];
}

const newest = <T extends { chosenAt?: number }>(rows: T[]) => rows.sort((a, b) => b.chosenAt! - a.chosenAt!);
const exists = (db: Saved, id: string) => id !== UNSORTED && (allCategoryIds.has(id) || db.categories.some((c) => c.id === id));

/** The saved item whose category the user picked for this name, if there is one. The latest pick wins. */
export function taughtItem(db: Saved, name: string): Item | undefined {
  const key = nameKey(name);
  if (key.length < 2 || NO_NAME.test(name.trim())) return;
  const taught = newest(db.items.filter((i) => i.chosenAt && exists(db, i.categoryId) && !NO_NAME.test(i.description)));
  const exact = taught.find((i) => nameKey(i.description) === key);
  // One wrong letter in seven is a misreading, unless the word that differs is a real one we know: a skirt is no shirt.
  const slips = Math.floor(key.length / 7);
  if (exact || !slips) return exact;
  return taught.find((i) => {
    const was = nameKey(i.description);
    return lettersApart(key, was) <= slips && !key.split(" ").some((w) => !was.split(" ").includes(w) && isKnownWord(w));
  });
}

/**
 * The bill the user last filed by hand for this shop. A shop filed two different ways lately, as a big
 * online store may be, sells many things, so its bills are left to be judged by what is on them.
 */
export function taughtBill(db: Saved, merchant: string): Transaction | undefined {
  const key = nameKey(merchant);
  if (key.length < 2) return;
  const [last, before] = newest(db.transactions.filter((t) => t.chosenAt && exists(db, t.categoryId) && nameKey(t.merchant || t.title) === key));
  return !before || before.categoryId === last?.categoryId ? last : undefined;
}
