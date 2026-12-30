import type { InferenceSession } from "onnxruntime-web";
import { BASE } from "./brand";
import { type Slice, UNLIKELY } from "./slices";
import { tidyVowels } from "./spelling";

// PaddleOCR (PP-OCRv6 small, Apache 2.0) running inside the browser. Two small neural networks:
// one looks at the whole photo and marks where there is text, the other reads each marked piece.
// It copes with ₹ signs, ruled tables, crooked photos and handwritten numbers, and says how sure it is.

type Point = { x: number; y: number };
/** A piece of text: the middle of its box, its size, and how far it is turned (radians). */
type Rect = Point & { w: number; h: number; angle: number };
export type Piece = Rect & { text: string; sure: number };

const assets = (p: string) => new URL(`${BASE}/vendor/${p}`, location.href).href;
let loaded: Promise<{ ort: typeof import("onnxruntime-web/wasm"); find: InferenceSession; read: InferenceSession; letters: string[] }> | undefined;

/** Download files of the reader, reporting how much of all of them is here. */
function downloader(progress: (fraction: number) => void) {
  const sizes = new Map<string, [number, number]>();
  return async (name: string) => {
    const res = await fetch(assets(`paddle/${name}`));
    if (!res.ok || !res.body) throw new Error(`Could not load ${name}`);
    const all = Number(res.headers.get("content-length")) || 0;
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    const from = res.body.getReader();
    for (let r = await from.read(); !r.done; r = await from.read()) {
      parts.push(r.value);
      got += r.value.length;
      sizes.set(name, [got, Math.max(all, got)]);
      const [a, b] = [...sizes.values()].reduce(([x, y], [p, q]) => [x + p, y + q], [0, 0]);
      if (b > 0) progress(a / b);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  };
}

/** Load once and keep. If it fails, for example with no internet on the first visit, the next bill tries again. */
function load(progress: (fraction: number) => void) {
  loaded ??= (async () => {
    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = assets("onnx/");
    // Several threads need a page that is isolated from other sites; vercel.json asks the browser for that.
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    ort.env.wasm.proxy = true; // work in the background, so the page never freezes
    const get = downloader(progress);
    const [a, b, letters] = await Promise.all([get("find-text.onnx"), get("read-letters-2.onnx"), get("letters.txt")]);
    const find = await ort.InferenceSession.create(a);
    const read = await ort.InferenceSession.create(b);
    return { ort, find, read, letters: alphabet(letters) };
  })();
  loaded.catch(() => { loaded = undefined; });
  return loaded;
}

/** Fetch and start the reader before a bill is chosen, so that the first one does not wait for it. */
export const warmUp = () => load(() => {}).then(() => {}, () => {});

const alphabet = (file: Uint8Array) => ["", ...new TextDecoder().decode(file).split("\n"), " "];

let hindi: Promise<{ read: InferenceSession; letters: string[] }> | undefined;
/** A third network, 8 MB, that knows Hindi and Marathi. Downloaded only when a bill has words the main one cannot read. */
function loadHindi(progress: (fraction: number) => void) {
  hindi ??= (async () => {
    const { ort } = await load(progress);
    const get = downloader(progress);
    const [a, letters] = await Promise.all([get("read-hindi.onnx"), get("letters-hindi.txt")]);
    return { read: await ort.InferenceSession.create(a), letters: alphabet(letters) };
  })();
  hindi.catch(() => { hindi = undefined; });
  return hindi;
}

/** Colours as the networks were trained to see them: blue, green, red, from -1 to 1, one layer after another. */
function tensorOf(c: HTMLCanvasElement): Float32Array {
  const { data } = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
  const n = c.width * c.height;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k * n + i] = data[i * 4 + 2 - k] / 127.5 - 1;
  return out;
}

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  [c.width, c.height] = [w, h];
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  return [c, g] as const;
};

/** The smallest box, at any angle, around these points. */
export function smallestBox(points: Point[]): Rect {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const side = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && (out.at(-1)!.x - out.at(-2)!.x) * (p.y - out.at(-2)!.y) - (out.at(-1)!.y - out.at(-2)!.y) * (p.x - out.at(-2)!.x) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const hull = [...side(sorted), ...side(sorted.reverse())];
  let best: Rect | null = null;
  for (let i = 0; i < Math.max(1, hull.length); i++) {
    const a = hull[i] ?? points[0], b = hull[(i + 1) % hull.length] ?? a;
    let angle = Math.atan2(b.y - a.y, b.x - a.x) % (Math.PI / 2);
    // Text runs across, so of the four ways to describe one box take the flattest.
    if (angle > Math.PI / 4) angle -= Math.PI / 2;
    if (angle <= -Math.PI / 4) angle += Math.PI / 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of hull.length ? hull : points) {
      const u = p.x * cos + p.y * sin, v = p.y * cos - p.x * sin;
      [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
    }
    const [w, h, u, v] = [u1 - u0 + 1, v1 - v0 + 1, (u0 + u1 + 1) / 2, (v0 + v1 + 1) / 2];
    if (!best || w * h < best.w * best.h) best = { x: u * cos - v * sin, y: u * sin + v * cos, w, h, angle };
  }
  return best!;
}

/** The first network gives every dot a chance of being text. Group the likely dots into boxes. */
export function boxesFrom(map: Float32Array, w: number, h: number): Rect[] {
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map[y * w + x] > 0.3) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + dx < w && y + dy < h) on[(y + dy) * w + x + dx] = 1;
  const out: Rect[] = [];
  const stack: number[] = [];
  for (let s = 0; s < on.length; s++) {
    if (on[s] !== 1) continue;
    const edge: Point[] = [];
    let sum = 0, count = 0;
    stack.push(s);
    on[s] = 2;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w;
      sum += map[i];
      count++;
      let inside = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
        const j = i + dy * w + dx;
        if (on[j]) inside++;
        if (on[j] === 1) { on[j] = 2; stack.push(j); }
      }
      if (inside < 9) edge.push({ x, y });
    }
    if (count < 12 || !edge.length || sum / count < 0.45) continue;
    const box = smallestBox(edge);
    if (Math.min(box.w, box.h) < 3) continue;
    // The network marks the heart of each word on purpose, so neighbours stay apart. Grow it back.
    const grow = (box.w * box.h * 1.6) / (box.w + box.h);
    out.push({ ...box, w: box.w + grow, h: box.h + grow });
  }
  return out;
}

/** "39 o00" is a handwritten 39000, and "ぎ95.00" is ₹95.00: the network never saw enough rupee signs. */
export const fixDigits = (s: string) => s.replace(/ぎ(?=\s?\d)/g, "₹").replace(/^\d[\doOaD ]{3,}$/, (n) => (/[oOaD]/.test(n) && (n.match(/\d/g)?.length ?? 0) * 2 >= n.length ? n.replace(/[oOaD]/g, "0").replaceAll(" ", "") : n));

const HEIGHT = 48; // the second network reads strips of exactly this height

/** Cut one turned piece out of the photo and lay it flat. */
export function cutOut(source: HTMLCanvasElement, b: Rect, height: number, edge = 0): HTMLCanvasElement {
  const by = height / b.h;
  const width = Math.min(3200, Math.max(16, Math.ceil(b.w * by)));
  const [strip, s] = canvasOf(width + edge * 2, height + edge * 2);
  s.fillStyle = "#fff";
  s.fillRect(0, 0, strip.width, strip.height);
  s.beginPath();
  s.rect(edge, edge, width, height);
  s.clip();
  s.translate(edge, edge);
  s.scale(width / b.w, by);
  s.translate(b.w / 2, b.h / 2);
  s.rotate(-b.angle);
  s.drawImage(source, -b.x, -b.y);
  return strip;
}

type Heard = { text: string; sure: number };

/** One guess per narrow slice. The same letter twice in a row is one letter, and 0 is "nothing here". */
function spell(letters: string[], steps: number, top: (t: number) => number, chance: (t: number) => number): Heard {
  let text = "", total = 0, count = 0, before = 0;
  for (let t = 0; t < steps; t++) {
    const k = top(t);
    if (k && k !== before) {
      text += letters[k] ?? "";
      total += chance(t);
      count++;
    }
    before = k;
  }
  return { text: text.trim(), sure: text.trim() ? total / count : 0 };
}

/**
 * Read one strip. The network itself picks the best of its 18,710 letters for every slice (two steps we added at its
 * end), so only the answers come back and not every chance.
 */
async function readStrip(ort: typeof import("onnxruntime-web/wasm"), read: InferenceSession, letters: string[], strip: HTMLCanvasElement): Promise<Heard> {
  const { top, chance } = await read.run({ [read.inputNames[0]]: new ort.Tensor("float32", tensorOf(strip), [1, 3, HEIGHT, strip.width]) }, ["top", "chance"]);
  return spell(letters, top.dims[1], (t) => (top.data as Int32Array)[t], (t) => (chance.data as Float32Array)[t]);
}

/** Read one strip with the Hindi network, and keep every likely letter of every slice for mending words later. */
async function readHindiStrip(ort: typeof import("onnxruntime-web/wasm"), read: InferenceSession, letters: string[], strip: HTMLCanvasElement, slices: Slice[]): Promise<Heard> {
  const result = await read.run({ [read.inputNames[0]]: new ort.Tensor("float32", tensorOf(strip), [1, 3, HEIGHT, strip.width]) });
  const { data, dims } = result[read.outputNames[0]];
  const chances = data as Float32Array, [steps, size] = [dims[1], dims[2]];
  const best = Array.from({ length: steps }, (_, t) => {
    let top = 0;
    const slice: Slice = {};
    for (let k = 0; k < size; k++) {
      const c = chances[t * size + k];
      if (c > chances[t * size + top]) top = k;
      if (c > UNLIKELY) slice[letters[k] ?? ""] = c;
    }
    slices.push(slice);
    return top;
  });
  return spell(letters, steps, (t) => best[t], (t) => chances[t * size + best[t]]);
}

export type Reading = { text: string; sure: number; slices: Slice[] };
/** Read pieces again with the Hindi network. */
export async function readHindi(source: HTMLCanvasElement, pieces: Rect[], progress: (fraction: number) => void): Promise<Reading[]> {
  const { ort } = await load(progress);
  const { read, letters } = await loadHindi(progress);
  const out: Reading[] = [];
  for (const b of pieces) {
    const slices: Slice[] = [];
    const { text, sure } = await readHindiStrip(ort, read, letters, cutOut(source, b, HEIGHT), slices);
    out.push({ text: tidyVowels(text), sure, slices });
  }
  return out;
}

/** Where the text is. */
async function findBoxes(ort: typeof import("onnxruntime-web/wasm"), find: InferenceSession, source: HTMLCanvasElement): Promise<Rect[]> {
  const { width: W, height: H } = source;
  const scale = Math.min(Math.max(1, 736 / Math.min(W, H)), 1920 / Math.max(W, H));
  const [w, h] = [W, H].map((n) => Math.max(32, Math.round((n * scale) / 32) * 32));
  const [small, g] = canvasOf(w, h);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, w, h);
  g.drawImage(source, 0, 0, w, h);
  const seen = await find.run({ [find.inputNames[0]]: new ort.Tensor("float32", tensorOf(small), [1, 3, h, w]) });
  return boxesFrom(seen[find.outputNames[0]].data as Float32Array, w, h).map((b) => ({ ...b, x: (b.x * W) / w, y: (b.y * H) / h, w: (b.w * W) / w, h: (b.h * H) / h }));
}

const LINES_TO_TRY = 12;
/** Is the page standing on its head? Read some of its longest lines both ways up and see which way makes sense. */
export async function isUpsideDown(source: HTMLCanvasElement): Promise<boolean> {
  const { ort, find, read, letters } = await load(() => {});
  const boxes = (await findBoxes(ort, find, source)).filter((b) => b.w > b.h * 3).sort((a, b) => b.w - a.w).slice(0, LINES_TO_TRY);
  let up = 0, down = 0;
  for (const b of boxes) {
    const strip = cutOut(source, b, HEIGHT);
    const [over, g] = canvasOf(strip.width, strip.height);
    g.translate(strip.width, strip.height);
    g.rotate(Math.PI);
    g.drawImage(strip, 0, 0);
    up += (await readStrip(ort, read, letters, strip)).sure;
    down += (await readStrip(ort, read, letters, over)).sure;
  }
  return down > up;
}

/** Every piece of text on the picture, or `sideways` when most of it runs up the page and it needs a turn first. */
export async function readPieces(source: HTMLCanvasElement, progress: (stage: "load" | "read", fraction: number) => void): Promise<{ pieces: Piece[]; sideways: boolean }> {
  const { ort, find, read, letters } = await load((f) => progress("load", f));
  progress("read", 0);
  const boxes = await findBoxes(ort, find, source);
  const out: Piece[] = [];
  const long = boxes.filter((b) => Math.max(b.w, b.h) > Math.min(b.w, b.h) * 2);
  if (long.filter((b) => b.h > b.w).length > long.length / 2) return { pieces: [], sideways: true };
  for (const [n, b] of boxes.entries()) {
    if (b.h > b.w * 1.5) continue; // a word printed up the side; nothing on a bill that matters is
    const { text, sure } = await readStrip(ort, read, letters, cutOut(source, b, HEIGHT));
    // Ink the network finds no letter in is kept too: it is often a Tamil or Bengali word.
    out.push({ ...b, text: fixDigits(text), sure });
    progress("read", (n + 1) / boxes.length);
  }
  return { pieces: out, sideways: false };
}

/** How much of two readings is the same, from 0 to 1, by their pairs of letters. */
function alike(a: string, b: string): number {
  const pairs = (s: string) => { const t = s.toLowerCase().replace(/[^\p{L}\d]/gu, ""); return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2))); };
  const [x, y] = [pairs(a), pairs(b)];
  return (2 * [...x].filter((q) => y.has(q)).length) / Math.max(1, x.size + y.size);
}

/**
 * A second look at one line of small print, from close up. On the whole page its letters are a few dots high, so the box
 * around them can miss the edges or run two words together. Cut out and enlarged, the same print is found and read anew.
 */
export async function lookCloser(source: HTMLCanvasElement, p: Piece): Promise<{ text: string; sure: number }> {
  const strip = cutOut(source, { ...p, w: p.w + p.h * 4, h: p.h * 3 }, 144), by = 48 / p.h;
  const near = (await readPieces(strip, () => {})).pieces.filter((q) => q.text && q.sure >= 0.5 && Math.abs(q.x - strip.width / 2) < (p.w / 2 + p.h) * by);
  // The lines above and below are in the picture too: take the one that says nearly the same.
  const best = rowsOf(near).map((r) => { const line = [...r.pieces].sort((a, b) => a.x - b.x), text = line.map((q) => q.text).join(" "); return { line, text, same: alike(p.text, text) }; }).sort((a, b) => b.same - a.same)[0];
  if (!best || best.same < 0.5) return { text: "", sure: 0 };
  return { text: best.text, sure: best.line.reduce((a, q) => a + q.sure * q.w, 0) / best.line.reduce((a, q) => a + q.w, 0) };
}

export type Row = { text: string; pieces: Piece[]; at: number[] };

/** Put the pieces back into printed lines, left to right, with gaps where the paper has them. */
export function rowsOf(pieces: Piece[]): Row[] {
  if (!pieces.length) return [];
  // The whole page may be a little crooked: go by the usual tilt of its longer pieces.
  const long = pieces.filter((p) => p.w > p.h * 3).map((p) => p.angle).sort((a, b) => a - b);
  const tilt = long[Math.floor(long.length / 2)] ?? 0;
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const flat = pieces.map((p) => ({ p, x: p.x * cos + p.y * sin - p.w / 2, y: p.y * cos - p.x * sin })).sort((a, b) => a.y - b.y);
  const rows: (typeof flat)[] = [];
  for (const q of flat) {
    // Same line: the middles are close, measured against the smaller of the two.
    const row = rows.filter((r) => {
      const near = r.reduce((a, b) => (Math.abs(b.x - q.x) < Math.abs(a.x - q.x) ? b : a));
      return Math.abs(near.y - q.y) < Math.min(near.p.h, q.p.h) * 0.5 && !r.some((o) => Math.min(o.x + o.p.w, q.x + q.p.w) - Math.max(o.x, q.x) > Math.min(o.p.w, q.p.w) * 0.5);
    }).at(-1);
    if (row) row.push(q);
    else rows.push([q]);
  }
  return rows.sort((a, b) => a.reduce((s, q) => s + q.y, 0) / a.length - b.reduce((s, q) => s + q.y, 0) / b.length).map((r) => {
    r.sort((a, b) => a.x - b.x);
    const at: number[] = [];
    const text = r.reduce((t, q, i) => {
      const gap = i ? (q.x - (r[i - 1].x + r[i - 1].p.w)) / q.p.h : 0;
      const line = t + (i ? " ".repeat(gap > 1.5 ? 4 : gap > -0.1 ? 2 : 1) : "");
      at.push(line.length);
      return line + q.p.text;
    }, "");
    return { text, pieces: r.map((q) => q.p), at };
  });
}
