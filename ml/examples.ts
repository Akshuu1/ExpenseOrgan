// Turns bills that the app has read into examples for ml/train.mjs. See ml/README.md.
// Only clues are written out ("the word total stands beside it"), never an amount, a name or an address.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { parseBill } from "../src/lib/parse";
import type { Choice } from "../src/lib/ranker";

/** part: set for bills that already have one, so that a test bill stays a test bill when more are added. shop: bills with the same shop stay together. tuned: we looked at this bill while writing the rules. */
type Bill = { id: string; set: string; language: string; real: boolean; shop: string; total: number; tuned?: boolean; reading: string; part?: "train" | "validation" | "test" };
const [list, out] = process.argv.slice(2);
const bills: Bill[] = JSON.parse(readFileSync(list, "utf8"));

const SHARE = { train: 0.7, validation: 0.15, test: 0.15 };
type Part = keyof typeof SHARE;
const PARTS = Object.keys(SHARE) as Part[];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1_000_003, 7);

/**
 * 70% train, 15% validation, 15% test, inside every set, so each language is in each part.
 * A shop is wholly in one part: the test is always on shops the model has never seen.
 * A shop from which we tuned the rules is never in the test.
 */
function split(): Map<string, Part> {
  const where = new Map<string, Part>();
  for (const set of new Set(bills.map((b) => b.set))) {
    const shops = new Map<string, Bill[]>();
    for (const b of bills) if (b.set === set) shops.set(b.shop, [...(shops.get(b.shop) ?? []), b]);
    const all = [...shops.values()].flat().length;
    const filled = { train: 0, validation: 0, test: 0 };
    // Tuned shops choose first, because they have less choice. Then big shops, then by chance.
    const order = [...shops].map(([shop, rows]) => ({ shop, rows, tuned: rows.some((r) => r.tuned) })).sort((a, b) => Number(b.tuned) - Number(a.tuned) || b.rows.length - a.rows.length || hash(a.shop) - hash(b.shop));
    for (const { rows, tuned } of order) {
      const room = (p: Part) => (SHARE[p] * all - filled[p]) / (SHARE[p] * all);
      const best = PARTS.filter((p) => !tuned || p !== "test").reduce((a, b) => (room(b) > room(a) ? b : a));
      filled[best] += rows.length;
      for (const r of rows) where.set(r.id, r.part ?? best);
    }
  }
  return where;
}

const where = split();
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(Object.fromEntries(where)));
const parts: Record<Part, object[]> = { train: [], validation: [], test: [] };
const ids = new Map<string, number>();
for (const b of bills) {
  const read = JSON.parse(readFileSync(b.reading, "utf8"));
  const answer = Math.round(b.total * 100);
  let choices: Choice[] = [], rule = 0;
  const x = parseBill(read.text, "ocr", !read.language || read.language === "en" ? "" : read.language, (c, r) => { choices = c; rule = r.total; return undefined; });
  parts[where.get(b.id)!].push({
    shop: b.shop, set: b.set, language: b.language, real: b.real,
    right: choices.findIndex((c) => c.value === answer), // -1: the reader lost the amount, so no choice can be right
    rule: choices.findIndex((c) => c.value === rule),
    before: x.total === answer,
    choices: choices.map((c) => c.clues.map((k) => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1))),
  });
}
// A clue from a handful of shops is chance, or somebody's name. It does not leave this script.
const seen = new Map<number, Set<string>>();
type Row = { shop?: string; choices: number[][] };
for (const e of Object.values(parts).flat() as Row[]) for (const c of new Set(e.choices.flat())) seen.set(c, (seen.get(c) ?? new Set()).add(e.shop!));
const kept = [...ids].filter(([, i]) => (seen.get(i)?.size ?? 0) >= 8);
const to = new Map(kept.map(([, i], n) => [i, n]));
for (const e of Object.values(parts).flat() as Row[]) {
  delete e.shop;
  e.choices = e.choices.map((c) => c.filter((k) => to.has(k)).map((k) => to.get(k)!));
}
writeFileSync(out, gzipSync(JSON.stringify({ clues: kept.map(([k]) => k), ...parts })));
for (const p of PARTS) console.log(`${p}: ${parts[p].length} bills, ${(parts[p] as { right: number }[]).filter((e) => e.right < 0).length} without the right amount in the text`);
