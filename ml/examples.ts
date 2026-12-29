// Turns receipts that the app has read into examples for ml/train.mjs. See ml/README.md.
// Only clues are written out ("the word total stands beside it"), never an amount, a name or an address.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseBill } from "../src/lib/parse";
import type { Choice } from "../src/lib/ranker";

const [texts, keys, tunedOn, out] = process.argv.slice(2);
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));
/** Receipts we looked at while writing the rules. Their shops may never be in the test. */
const known = new Set<string>(json(tunedOn));

const shopOf = (s: string) => s.toLowerCase().replace(/\b(sdn|bhd|co|m|the|enterprise|trading)\b/g, " ").replace(/[^a-z]+/g, "").slice(0, 10);
const files = readdirSync(keys).filter((f) => f.endsWith(".json")).sort();
const shops = new Map(files.map((f) => [f, shopOf(String(json(`${keys}/${f}`).company ?? "")) || f]));
const seen = new Set(files.filter((f) => known.has(f.replace(".json", ".jpg"))).map((f) => shops.get(f)!));
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1_000_003, 7);
/** A shop is wholly in one part, so the model is always tested on shops it has never seen. */
const partOf = (shop: string) => (seen.has(shop) ? (hash(shop) % 4 ? "train" : "validation") : ["test", "test", "train", "validation", "train"][hash(shop) % 5]);

const parts: Record<string, unknown[]> = { train: [], validation: [], test: [] };
const missing: Record<string, number> = { train: 0, validation: 0, test: 0 };
const ids = new Map<string, number>();
for (const f of files) {
  const read = (() => { try { return json(`${texts}/${f.replace(".json", ".jpg.json")}`); } catch { return null; } })();
  const answer = Math.round(Number(String(json(`${keys}/${f}`).total ?? "").replace(/[^\d.]/g, "")) * 100);
  if (!read || !answer) continue;
  let choices: Choice[] = [], rule = 0;
  const x = parseBill(read.text, "ocr", read.old ? "" : read.language === "en" ? "" : read.language, (c, r) => { choices = c; rule = r.total; return undefined; });
  const part = partOf(shops.get(f)!);
  const right = choices.findIndex((c) => c.value === answer);
  if (right < 0) missing[part]++; // the reader lost the amount, so no choice can be right
  parts[part].push({ right, rule: choices.findIndex((c) => c.value === rule), before: x.total === answer, choices: choices.map((c) => c.clues.map((k) => ids.get(k) ?? (ids.set(k, ids.size), ids.size - 1))) });
}
writeFileSync(out, JSON.stringify({ clues: [...ids.keys()], ...parts }));
console.log(Object.entries(parts).map(([k, v]) => `${k}: ${v.length} receipts, ${missing[k]} without the right amount in the text`).join("\n"));
