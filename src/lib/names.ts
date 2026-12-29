import type { Line, Worker } from "tesseract.js";
import { LANGUAGES } from "./words";

// An Indian shop bill often mixes scripts: English headings and numbers, but "बासमती चावल" or "பருப்பு" as the
// item. The English model turns such a name into nonsense, and says so itself: real words score 85 or
// more out of 100, nonsense mostly under 40. Only those words are cut out and read by the Indian models.

const NATIVE = /[\u0900-\u0d7f]/;
const SCRIPT: Record<string, RegExp> = {
  hi: /[\u0900-\u097f]/g, bn: /[\u0980-\u09ff]/g, pa: /[\u0a00-\u0a7f]/g, gu: /[\u0a80-\u0aff]/g,
  ta: /[\u0b80-\u0bff]/g, te: /[\u0c00-\u0c7f]/g, kn: /[\u0c80-\u0cff]/g, ml: /[\u0d00-\u0d7f]/g,
};
export const INDIAN = Object.keys(SCRIPT);
const UNSURE = 70;
const HALF_SURE = 85;
const WHOLE = /\s\d{2,6}\s*$/;
const DECIMAL = /\d[.,]\d{2}\b/;

type Box = { x0: number; y0: number; x1: number; y1: number };
type Doubt = { line: string; words: string[]; box: Box };

/** Words the reader was unsure of, on the rows from the first price to the last. */
export function doubts(lines: Pick<Line, "text" | "words" | "bbox">[]): Doubt[] {
  // Handwritten bills have no paise. Everywhere else a price shows them, and an address does not.
  const price = lines.some((l) => DECIMAL.test(l.text)) ? DECIMAL : WHOLE;
  const priced = lines.map((l) => price.test(l.text));
  const first = priced.indexOf(true), last = priced.lastIndexOf(true);
  return lines.slice(first < 0 ? lines.length : first, last + 1).flatMap((l) => {
    const h = l.bbox.y1 - l.bbox.y0;
    // Wide gaps separate the columns.
    const columns: (typeof l.words)[] = [];
    for (const w of l.words) {
      const before = columns.at(-1)?.at(-1);
      if (before && w.bbox.x0 - before.bbox.x1 < h * 1.2) columns.at(-1)!.push(w);
      else columns.push([w]);
    }
    return columns.flatMap((c) => {
      let from = c.findIndex((w) => w.confidence < UNSURE), to = c.findLastIndex((w) => w.confidence < UNSURE);
      if (from < 0) return [];
      // A neighbour that is only half sure is usually the rest of the same name.
      while (from > 0 && c[from - 1].confidence < HALF_SURE) from--;
      while (to < c.length - 1 && c[to + 1].confidence < HALF_SURE) to++;
      const words = c.slice(from, to + 1);
      const box = { x0: words[0].bbox.x0, x1: words.at(-1)!.bbox.x1, y0: l.bbox.y0, y1: l.bbox.y1 };
      const text = words.map((w) => w.text);
      // A blurred number or a speck of dirt is not a name.
      if (box.x1 - box.x0 < h || /^[\d.,:;\s₹|-]+$/.test(text.join(" ")) && DECIMAL.test(text.join(" "))) return [];
      return [{ line: l.text, words: text, box }];
    });
  });
}


export type Reading = { language: string; text: string; confidence: number };

/** The most certain reading that is really written in the script of its language. */
export function pickReading(all: Reading[], usual = ""): string {
  const score = (r: Reading) => r.confidence + (r.language === usual ? 10 : 0);
  const good = all.map((r) => ({ ...r, text: r.text.replace(/[\u200c\u200d]/g, "").replace(/^[\s|।.,:;'"-]+|[\s|।,:;'"-]+$/g, "").replace(/\s+/g, " ") })).filter((r) => {
    const own = r.text.match(SCRIPT[r.language])?.length ?? 0;
    return own >= 2 && own >= r.text.replace(/\s/g, "").length * 0.7 && score(r) >= 80;
  });
  return good.sort((a, b) => score(b) - score(a))[0]?.text ?? "";
}

/** Put a name back where the nonsense stood. */
export function putBack(text: string, d: Doubt, name: string): string {
  const start = d.line.indexOf(d.words[0]);
  const lastWord = d.words.at(-1)!;
  const end = d.words.length > 1 ? d.line.indexOf(lastWord, start + d.words[0].length) : start;
  if (start < 0 || end < 0) return text;
  return text.replace(d.line.trimEnd(), () => (d.line.slice(0, start) + name + d.line.slice(end + lastWord.length)).trimEnd());
}

type Page = { canvas: HTMLCanvasElement; lines: Line[]; text: string };

/** Read every cut-out with the Indian models until each has a sure answer. Gives back the script seen most. */
async function readCuts(jobs: { cut: HTMLCanvasElement; readings: Reading[] }[], start: (model: string) => Promise<Worker>, only = ""): Promise<string> {
  const queue = only ? [only] : [...INDIAN].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const settled = () => jobs.every((j) => j.readings.some((r) => r.confidence >= 90 && pickReading([r])));
  // Two at a time: eight models together are too much for a small phone.
  await Promise.all([0, 1].map(async () => {
    for (let id = queue.shift(); id && !settled(); id = queue.shift()) {
      let worker: Worker | undefined;
      try {
        worker = await start(LANGUAGES[id].model);
        for (const j of jobs) {
          const { data } = await worker.recognize(j.cut);
          j.readings.push({ language: id, text: data.text, confidence: data.confidence });
        }
      } catch {
        // This model is not on the device yet and there is no internet. The others may still do.
      } finally {
        await worker?.terminate();
      }
    }
  }));
  // One bill rarely mixes many scripts, so the script seen most often helps with a doubtful name.
  const seen = jobs.flatMap((j) => {
    const text = pickReading(j.readings);
    return INDIAN.filter((id) => text.match(SCRIPT[id]));
  });
  return !seen.length ? "" : INDIAN.reduce((a, b) => (seen.filter((x) => x === b).length > seen.filter((x) => x === a).length ? b : a));
}

/**
 * Read the unsure names again. Gives back the text with those names in their own script,
 * and the words that could not be read either way.
 */
export async function readNames(pages: Page[], straighten: (c: HTMLCanvasElement) => Promise<HTMLCanvasElement>, start: (model: string) => Promise<Worker>, onStart: () => void): Promise<{ text: string; found: number; unclear: string[] } | null> {
  const jobs: { page: number; doubt: Doubt; cut: HTMLCanvasElement; readings: Reading[] }[] = [];
  for (const [page, p] of pages.entries()) {
    const list = doubts(p.lines);
    if (!list.length) continue;
    const image = await straighten(p.canvas);
    for (const doubt of list.slice(0, 40)) {
      const { x0, y0, x1, y1 } = doubt.box, edge = 14;
      const cut = document.createElement("canvas");
      cut.width = x1 - x0 + edge * 2;
      cut.height = y1 - y0 + edge * 2;
      const g = cut.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, cut.width, cut.height);
      g.drawImage(image, edge - x0, edge - y0);
      jobs.push({ page, doubt, cut, readings: [] });
    }
  }
  if (!jobs.length) return null;
  onStart();
  const usual = await readCuts(jobs, start);
  const texts = pages.map((p) => p.text);
  const unclear: string[] = [];
  let found = 0;
  for (const j of jobs) {
    const name = pickReading(j.readings, usual);
    if (name && NATIVE.test(name)) {
      texts[j.page] = putBack(texts[j.page], j.doubt, name);
      found++;
    } else unclear.push(...j.doubt.words.filter((w) => w.length > 2));
  }
  return { text: texts.join("\n"), found, unclear };
}
const ORDER = ["hi", "ta", "te", "kn", "ml", "bn", "gu", "pa"];

/** The same for the pieces PaddleOCR could not read: it knows no Indian script, and its low score says so. */
export async function readUnsure(cuts: HTMLCanvasElement[], start: (model: string) => Promise<Worker>, only = ""): Promise<string[]> {
  const jobs = cuts.map((cut) => ({ cut, readings: [] as Reading[] }));
  let usual = await readCuts(jobs, start, only);
  // Print this clear, yet some words still unread: they may be in another script. Handwriting stops here.
  const rest = jobs.filter((j) => !pickReading(j.readings));
  if (only && usual && rest.length) usual = (await readCuts(rest, start), only);
  return jobs.map((j) => pickReading(j.readings, usual));
}
