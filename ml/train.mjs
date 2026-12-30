// Trains the model that picks the total. Run: node ml/train.mjs
// train: learned from. validation: used to choose the settings. test: looked at once, at the end, for an honest number.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { chances, examOf, learn } from "../src/lib/ranker.ts";

const at = (f) => new URL(f, import.meta.url);
const { clues, ...parts } = JSON.parse(gunzipSync(readFileSync(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? at("total-examples.json.gz"))));
const seenIn = new Map();
for (const e of parts.train) for (const c of new Set(e.choices.flat())) seenIn.set(c, (seenIn.get(c) ?? 0) + 1);

/** A word seen on one or two receipts is chance, or somebody's name. Leave it out. */
const ready = (rows, least) => rows.filter((e) => e.choices.length).map((e) => ({ ...e, choices: e.choices.map((c) => c.filter((k) => (seenIn.get(k) ?? 0) >= least).map((k) => clues[k])) }));
const usable = (rows) => rows.filter((e) => e.right >= 0);

/** What the app would fill in: the rules' answer, unless the model is sure enough of another. */
const answer = (e, w, sure) => {
  const p = chances(e.choices, w), best = p.indexOf(Math.max(...p));
  return best !== e.rule && p[best] >= (e.rule >= 0 && e.choices[e.rule].includes("the rules are sure") ? 0.9 : sure) ? best : e.rule;
};
const right = (rows, w, sure) => rows.filter((e) => e.right >= 0 && answer(e, w, sure) === e.right).length;

/** Some of each language, taken in turn. */
const spread = (rows, n) => {
  const lists = Object.values(Object.groupBy(rows, (e) => e.language)), out = [];
  for (let i = 0; out.length < Math.min(n, rows.length); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out;
};

let best;
for (const [least, rate, rounds, hold] of [[5, 0.03, 10, 0.003], [3, 0.03, 10, 0.003], [5, 0.02, 15, 0.001], [5, 0.05, 6, 0.003], [5, 0.1, 10, 0.01], [5, 0.03, 30, 0.01], [8, 0.03, 20, 0.03]]) {
  const w = learn(usable(ready(parts.train, least)), {}, { rate, rounds, hold });
  const val = usable(ready(parts.validation, least));
  // How surprised the model is by the right answers. Finer than counting, so it settles ties.
  const loss = val.reduce((a, e) => a - Math.log(Math.max(1e-9, chances(e.choices, w)[e.right])), 0) / val.length;
  if (!best || loss < best.loss) best = { loss, least, rate, rounds, hold, w };
}
const { w, least, rate, rounds, hold, loss } = best;
const val = ready(parts.validation, least), test = ready(parts.test, least), train = ready(parts.train, least);
// Where the right answers outnumber the wrong ones the most: an empty box is better than a wrong amount.
const wrong = (rows, w, sure) => rows.filter((e) => { const a = answer(e, w, sure); return a >= 0 && a !== e.right; }).length;
const cuts = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((sure) => ({ sure, right: right(val, w, sure), wrong: wrong(val, w, sure) }));
const { sure } = cuts.reduce((a, b) => (b.right - b.wrong >= a.right - a.wrong ? b : a));

const part = (rows) => ({ receipts: rows.length, rules: rows.filter((e) => e.right >= 0 && e.rule === e.right).length, model: examOf(usable(rows), w), together: right(rows, w, sure) });
const bySet = (rows) => Object.fromEntries(Object.entries(Object.groupBy(rows, (e) => `${e.set} ${e.real ? "photo" : "made up"}`)).sort().map(([k, r]) => [k, part(r)]));
console.log({ least, rate, rounds, hold, loss: loss.toFixed(3), sure, clues: Object.keys(w).length }, cuts);
console.table({ train: part(train), validation: part(val) });
console.table(bySet(val));
// While settings or clues are still being changed, the test stays closed. A test that is looked at becomes training.
if (!process.argv.includes("--test") && !process.argv.includes("--save")) process.exit();

const photos = test.filter((e) => e.real);
const report = { train: part(train), validation: part(val), test: part(test), photos: part(photos), languages: new Set(parts.train.map((e) => e.language)).size };
console.table({ test: report.test, "test, real photos": part(photos), "test, made-up bills": part(test.filter((e) => !e.real)) });
console.table(bySet(test));
for (const [low, high] of [[0, 0.6], [0.6, 0.9], [0.9, 0.99], [0.99, 1.01]]) {
  const rows = test.map((e) => { const p = chances(e.choices, w), b = p.indexOf(Math.max(...p)); return [p[b], b === e.right]; }).filter(([p]) => p >= low && p < high);
  console.log(`test, chance ${low} to ${Math.min(1, high)}: ${rows.filter((r) => r[1]).length} of ${rows.length} right`);
}
if (process.argv.includes("--save")) {
  const round = Object.fromEntries(Object.entries(w).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, v]) => [k, Number(v.toFixed(3))]));
  // The app keeps some validation receipts to check itself: what it learns from the user must not make these worse.
  const names = Object.keys(round), id = new Map(names.map((n, i) => [n, i]));
  // A bill on which the model wavers can tip over from learning anything at all, and says nothing about harm.
  const clear = (e) => Math.max(...chances(e.choices, w)) >= 0.6;
  const exam = spread(usable(val).filter(clear), 80).map((e) => ({ right: e.right, choices: e.choices.map((c) => c.filter((k) => id.has(k)).map((k) => id.get(k))) }));
  writeFileSync(at("../src/lib/total-model.json"), JSON.stringify({ sure, report, weights: round, exam }));
}
