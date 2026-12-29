import type { Lesson } from "./classifier";
import { parseBill, type TotalModel } from "./parse";
import { chances, type Choice, type Example, learn, type Weights } from "./ranker";
import shipped from "./total-model.json";
import type { Doc, Item, Settings, Transaction, DocLink } from "./types";

// The reader learns from the bills you save. Every saved bill holds both the text that was read and the total you
// agreed to, which is exactly what the model needs. Nothing extra is stored and nothing leaves the device.
// Training is done again from the shipped model each time, so deleting or correcting a bill also unlearns it.

type Saved = { docs: Doc[]; links: DocLink[]; transactions: Transaction[]; items: Item[]; settings: Settings[] };

const START = shipped.weights as Weights;
const NAMES = Object.keys(START);
/** Bills the model was never trained on, in every language. What it learns from one person must not harm these. */
const EXAM: Example[] = shipped.exam.map((e) => ({ right: e.right, choices: e.choices.map((c) => c.map((i) => NAMES[i])) }));
export const REPORT = shipped.report;
const LATEST = 200;
const GROUPS = 5;
const CERTAIN = 0.9;

/** The model as parse.ts uses it: another total than the rules chose, but only when it is sure enough. */
export const modelWith = (w: Weights = START): TotalModel => (choices, rule) => {
  if (!choices.length) return;
  const p = chances(choices.map((c) => c.clues), w);
  const best = p.indexOf(Math.max(...p));
  const total = choices[best].value;
  if (total === rule.total) return p[best] >= CERTAIN ? { total, sure: true } : undefined;
  // Against rules that found several proofs, the model must be nearly certain. It may not know the bill's language.
  return p[best] >= (rule.sure ? CERTAIN : shipped.sure) ? { total, sure: p[best] >= CERTAIN } : undefined;
};

export type Lessons = {
  bills: number; // saved bills it could learn from
  corrected: number; // of those, bills whose total the user had to change
  checked: number; // bills it was checked on; one bill alone cannot be
  before: number; // right among those with the shipped model
  after: number; // right with a model that learned from the other bills
  exam: { of: number; before: number; after: number };
  used: boolean; // false: what it learned did not pass the check, so the shipped model stays
  weights: Weights;
  newClues: string[]; // what it leans on more than before, strongest first
};

const examples = new WeakMap<Doc, Map<number, Example | null>>();
function exampleOf(doc: Doc, total: number): Example | null {
  const known = examples.get(doc) ?? new Map<number, Example | null>();
  examples.set(doc, known);
  if (!known.has(total)) {
    let choices: Choice[] = [];
    const x = doc.extraction!;
    parseBill(x.text, x.engine, x.language === "en" ? "" : x.language, (c) => { choices = c; return undefined; });
    const right = choices.findIndex((c) => c.value === total);
    known.set(total, right < 0 || choices.length < 2 ? null : { right, choices: choices.map((c) => c.clues) });
  }
  return known.get(total)!;
}

/** The answer the app would give: the model's when it is sure enough, else the one of the rules. -1 is an empty box. */
export function answerTo(e: Example, w: Weights): number {
  const p = chances(e.choices, w), best = p.indexOf(Math.max(...p));
  const rule = e.choices.findIndex((c) => c.some((x) => x.startsWith("the rules ")));
  return p[best] >= (rule >= 0 && e.choices[rule].includes("the rules are sure") ? CERTAIN : shipped.sure) ? best : rule;
}
const examine = (rows: Example[], w: Weights) => {
  const given = rows.map((e) => [answerTo(e, w), e.right]);
  return { right: given.filter(([a, b]) => a === b).length, wrong: given.filter(([a, b]) => a !== b && a >= 0).length };
};

const study = (rows: Example[]) => learn(rows, START, { rounds: 15, rate: 0.15, hold: 0.05 });

/**
 * Learn from the saved bills, then check the result before trusting it. The check is cross-validation: the bills are
 * split into up to five groups, and each group is read by a model that learned only from the others.
 */
export function lessonsFrom(rows: Example[]): Omit<Lessons, "corrected"> {
  const groups = rows.length < 2 ? 0 : Math.min(GROUPS, rows.length);
  const w = rows.length ? study(rows) : START;
  const was = examine(EXAM, START), now = examine(EXAM, w);
  const exam = { of: EXAM.length, before: was.right, after: now.right };
  const before = groups ? examine(rows, START).right : 0;
  let after = 0;
  for (let g = 0; g < groups; g++) after += examine(rows.filter((_, i) => i % groups === g), study(rows.filter((_, i) => i % groups !== g))).right;
  // A wrong amount is worse than an empty box: not one more of those, and at most 2% fewer right ones.
  const used = rows.length > 0 && now.wrong <= was.wrong && now.right >= was.right - EXAM.length * 0.02 && after >= before;
  const newClues = Object.keys(w).map((c) => [c, w[c] - (START[c] ?? 0)] as const).filter(([c, d]) => d > 0.05 && /^(w|b|up):.*\p{L}{3}/u.test(c)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c.slice(c.indexOf(":") + 1));
  return { bills: rows.length, checked: groups ? rows.length : 0, before, after, exam, used, weights: used ? w : START, newClues };
}

let last: { transactions: Transaction[]; docs: Doc[]; links: DocLink[]; result: Lessons } | undefined;
export function lessonsOf(db: Saved): Lessons {
  if (last && last.transactions === db.transactions && last.docs === db.docs && last.links === db.links) return last.result;
  const byId = new Map(db.transactions.map((t) => [t.id, t]));
  const rows: Example[] = [];
  const used = new Set<string>();
  let corrected = 0;
  for (const l of [...db.links].reverse()) {
    if (l.entity !== "transaction" || used.has(l.entityId) || rows.length >= LATEST) continue;
    const doc = db.docs.find((d) => d.id === l.docId), t = byId.get(l.entityId);
    if (!doc?.extraction?.text || !t?.total) continue;
    used.add(l.entityId);
    const e = exampleOf(doc, Math.abs(t.total));
    if (!e) continue;
    rows.push(e);
    if (doc.extraction.total !== Math.abs(t.total)) corrected++;
  }
  const result = { ...lessonsFrom(rows), corrected };
  last = { transactions: db.transactions, docs: db.docs, links: db.links, result };
  return result;
}

const learns = (db: { settings: Settings[] }) => db.settings[0]?.learning !== false;
export const totalModel = (db: Saved): TotalModel => modelWith(learns(db) ? lessonsOf(db).weights : START);

let filed: { items: Item[]; lessons: Lesson[] } | undefined;
/** Names whose category the user picked by hand, so that names like them follow. */
export function filedByHand(db: Pick<Saved, "items" | "settings">): Lesson[] {
  if (!learns(db)) return [];
  if (filed?.items !== db.items) {
    const latest = new Map<string, Item>();
    for (const i of db.items) if (i.chosenAt && !/^Item \d+ \(name not clear\)$/.test(i.description) && i.chosenAt > (latest.get(i.description)?.chosenAt ?? 0)) latest.set(i.description, i);
    filed = { items: db.items, lessons: [...latest.values()].sort((a, b) => b.chosenAt! - a.chosenAt!).slice(0, 500).map((i) => ({ name: i.description, categoryId: i.categoryId })) };
  }
  return filed!.lessons;
}
