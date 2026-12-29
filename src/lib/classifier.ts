import { EXAMPLES } from "./category-examples";

// Files a name by the example names it looks most like (nearest neighbours). A name is cut into its words and into
// pieces of 3 and 4 letters, so "Aashirvaad Attta" still looks like "atta", and rare pieces count for more than common ones.
// There is no model to download: the index is made from the examples the first time it is needed.

const words = (s: string) => (s.toLowerCase().normalize("NFC").replace(/\u093c/g, "").match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => w.length > 1);

function pieces(name: string): Map<string, number> {
  const out = new Map<string, number>();
  const add = (key: string, weight: number) => out.set(key, (out.get(key) ?? 0) + weight);
  words(name).forEach((w, i, all) => {
    add(`=${w}`, 2);
    if (i) add(`=${all[i - 1]} ${w}`, 2);
    const p = `^${w}$`;
    for (const n of [3, 4]) for (let j = 0; j + n <= p.length; j++) add(p.slice(j, j + n), 1 / Math.sqrt(p.length));
  });
  return out;
}

type Index = { of: string[]; names: string[]; seen: Map<string, number>; at: Map<string, [number, number][]> };
let index: Index | undefined;

/** Weigh each piece by how rare it is, and make long and short names comparable. */
function weigh(name: string, { of, seen }: Index): [string, number][] {
  const all = [...pieces(name)].map(([key, w]): [string, number] => [key, w * Math.log((of.length + 1) / ((seen.get(key) ?? 0) + 1))]);
  const length = Math.hypot(...all.map(([, w]) => w)) || 1;
  return all.map(([key, w]) => [key, w / length]);
}

function build(): Index {
  const rows = Object.entries(EXAMPLES).flatMap(([id, list]) => list.split(", ").map((name) => ({ id, name })));
  const x: Index = { of: rows.map((r) => r.id), names: rows.map((r) => r.name), seen: new Map(), at: new Map() };
  for (const r of rows) for (const key of pieces(r.name).keys()) x.seen.set(key, (x.seen.get(key) ?? 0) + 1);
  rows.forEach((r, i) => {
    for (const [key, w] of weigh(r.name, x)) x.at.set(key, [...(x.at.get(key) ?? []), [i, w]]);
  });
  return x;
}

/** Whether this very word is in one of the examples. */
export const isKnownWord = (word: string) => (index ??= build()).seen.has(`=${words(word)[0] ?? ""}`);

/** A name the user filed by hand. It joins the examples, so names like it follow. */
export type Lesson = { name: string; categoryId: string };
const OWN = 1.25; // the user's own filing counts for more than ours
const weighed = new WeakMap<Lesson[], { lesson: Lesson; at: Map<string, number> }[]>();

/** The likeliest category, how alike the closest example is (0 to 1), which example that was, and whether the user taught it. */
export function nearest(name: string, lessons: Lesson[] = []): { categoryId: string; alike: number; example: string; taught: boolean } | null {
  const x = (index ??= build());
  const score = new Map<number, number>();
  const mine = weigh(name, x);
  for (const [key, w] of mine) for (const [i, v] of x.at.get(key) ?? []) score.set(i, (score.get(i) ?? 0) + w * v);
  if (!weighed.has(lessons)) weighed.set(lessons, lessons.map((lesson) => ({ lesson, at: new Map(weigh(lesson.name, x)) })));
  const own = weighed.get(lessons)!.map(({ lesson, at }) => ({ ...lesson, alike: mine.reduce((a, [key, w]) => a + w * (at.get(key) ?? 0), 0), taught: true }));
  const top = [...[...score].map(([i, alike]) => ({ name: x.names[i], categoryId: x.of[i], alike, taught: false })), ...own.filter((o) => o.alike > 0)]
    .sort((a, b) => b.alike * (b.taught ? OWN : 1) - a.alike * (a.taught ? OWN : 1)).slice(0, 5);
  if (!top.length) return null;
  const votes = new Map<string, number>();
  for (const t of top) votes.set(t.categoryId, (votes.get(t.categoryId) ?? 0) + (t.alike * (t.taught ? OWN : 1)) ** 2);
  const [categoryId] = [...votes].sort((a, b) => b[1] - a[1])[0];
  const best = top.filter((t) => t.categoryId === categoryId);
  return { categoryId, alike: top[0].alike, example: top[0].name, taught: best[0].taught };
}
