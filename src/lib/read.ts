"use client";
import type { Worker, WorkerOptions } from "tesseract.js";
import { BASE } from "./brand";
import { INDIAN, readNames, readUnsure } from "./names";
import { modelWith } from "./training";
import { fixLabels, mendReading, topicOf } from "./spelling";
import { cutOut, isUpsideDown, lookCloser, type Piece, type Reading, readHindi, readPieces, rowsOf } from "./paddle";
import { findDate, parseBill, type TotalModel, trust } from "./parse";
import type { Extraction } from "./types";
import { billWords, LANGUAGES, looksEnglish } from "./words";

// Reads a file on the user's own device. Nothing is uploaded, and it costs nothing to run.

export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const MAX_MB = 15;

/** Raise this whenever reading gets better, so bills read by an older version are offered a new reading. */
const READER = 17;
export const isOldReading = (x: Extraction | null) => !!x && (x.reader ?? 1) < READER;

/** Check the first bytes, not the file name: a renamed file does not get through. */
export async function sniff(file: Blob): Promise<"pdf" | "jpeg" | "png" | "webp" | "heic" | null> {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const s = String.fromCharCode(...b);
  if (s.startsWith("%PDF")) return "pdf";
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (s.startsWith("\x89PNG")) return "png";
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "webp";
  if (s.slice(4, 8) === "ftyp" && /hei|hev|mif1|msf1/.test(s.slice(8, 12))) return "heic";
  return null;
}

export async function sha256(file: Blob): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Progress = (message: string, fraction?: number) => void;
const assets = (p: string) => new URL(`${BASE}/${p}`, location.href).href;

async function pdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = assets("vendor/pdf.worker.min.mjs");
  return lib;
}

const MAX_PAGES = 5;

export async function openPdf(file: Blob) {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}
type Pdf = Awaited<ReturnType<typeof openPdf>>;

export async function renderPage(pdf: Pdf, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(n);
  const real = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(width / real.width, 12000 / real.height) }); // browsers refuse longer pictures
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** PDF text arrives as loose fragments with positions; put them back into printed lines. */
async function pdfText(pdf: Pdf): Promise<string> {
  const out: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    const bits = items.flatMap((i) => ("str" in i && i.str.trim() ? [{ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 10 }] : []));
    bits.sort((a, b) => b.y - a.y || a.x - b.x);
    let line: typeof bits = [];
    const flush = () => {
      line.sort((a, b) => a.x - b.x);
      // Arabic and Hebrew run from right to left.
      if (line.filter((b) => /[\u0590-\u06ff]/.test(b.s)).length * 2 >= line.length) line.reverse().forEach((b) => { b.x = -b.x - b.w; });
      out.push(line.reduce((t, b, i) => {
        const gap = i ? b.x - (line[i - 1].x + line[i - 1].w) : 0;
        return t + (gap > b.h * 0.8 ? "  " : gap > b.h * 0.12 ? " " : "") + b.s;
      }, ""));
      line = [];
    };
    for (const b of bits) {
      if (line.length && Math.abs(line[0].y - b.y) > b.h * 0.5) flush();
      line.push(b);
    }
    if (line.length) flush();
  }
  return out.join("\n");
}

type Look = "paper" | "whole";

/** Grey values of a picture, one per dot, and a way to put them back. */
function greys(c: HTMLCanvasElement) {
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const px = g.getImageData(0, 0, c.width, c.height);
  const v = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < v.length; i++) v[i] = (px.data[i * 4] * 77 + px.data[i * 4 + 1] * 150 + px.data[i * 4 + 2] * 29) >> 8;
  const put = () => {
    for (let i = 0; i < v.length; i++) px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = v[i];
    g.putImageData(px, 0, 0);
  };
  return { v, put };
}

/**
 * Cut the bill out of the photo. A hand, a table or a sofa behind it is otherwise "read" as letters.
 * Finds the grey level that best splits light from dark, then the widest band that is mostly light.
 */
function findPaper(c: HTMLCanvasElement): Box {
  const { width: w, height: h } = c;
  const { v } = greys(c);
  const hist = new Uint32Array(256);
  for (const x of v) hist[x]++;
  const sum = hist.reduce((a, n, i) => a + n * i, 0);
  let below = 0, belowSum = 0, best = 0, split = 128;
  for (let t = 0; t < 256; t++) {
    below += hist[t];
    belowSum += t * hist[t];
    const above = v.length - below;
    if (!below || !above) continue;
    const between = below * above * (belowSum / below - (sum - belowSum) / above) ** 2;
    if (between > best) [best, split] = [between, t];
  }
  const band = (light: Float32Array, need: number): [number, number] => {
    let out: [number, number] = [0, light.length];
    let start = -1, last = 0, longest = 0;
    for (let i = 0; i <= light.length; i++) {
      if (i < light.length && light[i] > need) {
        if (start < 0) start = i;
        last = i;
      } else if (start >= 0 && (i === light.length || i - last > light.length * 0.02)) {
        if (last - start > longest) [longest, out] = [last - start, [start, last + 1]];
        start = -1;
      }
    }
    return out;
  };
  const cols = new Float32Array(w), rows = new Float32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (v[y * w + x] > split) cols[x]++;
  // Measured against the paper, not the photo: on a short bill, half the photo is more than the paper
  // has beside its first letters, and "Toothpaste" lost its T.
  const [x0, x1] = band(cols, Math.min(h * 0.5, cols.reduce((a, b) => Math.max(a, b), 0) * 0.6));
  for (let y = 0; y < h; y++) for (let x = x0; x < x1; x++) if (v[y * w + x] > split) rows[y]++;
  const [y0, y1] = band(rows, (x1 - x0) * 0.35);
  if (x1 - x0 < w * 0.2 || y1 - y0 < h * 0.2) return { x: 0, y: 0, w, h }; // no clear sheet of paper: keep everything
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
type Box = { x: number; y: number; w: number; h: number };

/**
 * The printed lines of a table touch the letters, and the reader takes them for "|", "1" or "l". Finds the long
 * thin ones, and rubs them out when asked. Thick bars stay, since they can hold white words.
 * Returns how many lines run down the page: three or more means a table.
 */
function tableLines(c: HTMLCanvasElement, erase: boolean): number {
  const { width: w, height: h } = c;
  const { v, put } = greys(c);
  const DARK = 170;
  const thin = Math.max(4, Math.round(w / 200));
  const kill = new Uint8Array(w * h);
  /** Walk along one direction, and mark runs of dark dots that are long this way and thin the other way. */
  const walk = (outer: number, inner: number, step: number, across: number, long: number, found: (i: number) => void) => {
    for (let i = 0; i < outer; i++) for (let j = 0, start = -1; j <= inner; j++) {
      if (j < inner && v[i * across + j * step] < DARK) { if (start < 0) start = j; continue; }
      if (start >= 0 && j - start > long) {
        const thick = [0.2, 0.5, 0.8].map((f) => {
          const at = Math.round(start + (j - start) * f) * step;
          let n = 1;
          for (let k = i + 1; k < outer && n <= thin && v[k * across + at] < DARK; k++) n++;
          for (let k = i - 1; k >= 0 && n <= thin && v[k * across + at] < DARK; k--) n++;
          return n;
        }).sort((a, b) => a - b)[1];
        if (thick <= thin) {
          found(i);
          for (let k = start; k < j; k++) kill[i * across + k * step] = 1;
        }
      }
      start = -1;
    }
  };
  const down = new Set<number>();
  walk(w, h, w, 1, w * 0.045, (x) => down.add(Math.round(x / (w / 60))));
  if (!erase) return down.size;
  walk(h, w, 1, w, w * 0.09, () => {});
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (kill[y * w + x]) for (const d of [0, 1, -1, w, -w]) v[y * w + x + d] = 255;
  put();
  return down.size;
}

/**
 * Invoices love a coloured bar with the total in white. The reader only knows dark letters on light paper, so
 * find wide, mostly dark blocks and swap light and dark inside them.
 */
function invertBars(c: HTMLCanvasElement) {
  const { width: w, height: h } = c;
  const { v, put } = greys(c);
  const size = Math.max(6, Math.round(w / 90));
  const cols = Math.floor(w / size), rows = Math.floor(h / size);
  const isDark = (x0: number, y0: number, x1: number, y1: number) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (v[y * w + x] < 160) n++;
    return n / Math.max(1, (x1 - x0) * (y1 - y0));
  };
  const cells = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells[y * cols + x] = isDark(x * size, y * size, (x + 1) * size, (y + 1) * size) > 0.5 ? 1 : 0;
  let found = false;
  for (let at = 0; at < cells.length; at++) {
    if (cells[at] !== 1) continue;
    let left = cols, right = 0, top = rows, bottom = 0, n = 0;
    const todo = [at];
    cells[at] = 2;
    while (todo.length) {
      const i = todo.pop()!, x = i % cols, y = (i - x) / cols;
      [left, right, top, bottom, n] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y), n + 1];
      for (const [k, ok] of [[i - 1, x > 0], [i + 1, x < cols - 1], [i - cols, y > 0], [i + cols, y < rows - 1]] as const) if (ok && cells[k] === 1) { cells[k] = 2; todo.push(k); }
    }
    const wide = right - left + 1, high = bottom - top + 1;
    // A table top or the total: wide, not tall, and filled. A shadow, a picture or the desk behind the bill is not.
    if (wide < cols * 0.12 || high > wide || high > rows * 0.15 || high < 2 || n < wide * high * 0.6) continue;
    let [x0, x1, y0, y1] = [Math.max(0, (left - 1) * size), Math.min(w, (right + 2) * size), Math.max(0, (top - 1) * size), Math.min(h, (bottom + 2) * size)];
    while (y0 < y1 && isDark(x0, y0, x1, y0 + 1) < 0.5) y0++;
    while (y1 > y0 && isDark(x0, y1 - 1, x1, y1) < 0.5) y1--;
    while (x0 < x1 && isDark(x0, y0, x0 + 1, y1) < 0.5) x0++;
    while (x1 > x0 && isDark(x1 - 1, y0, x1, y1) < 0.5) x1--;
    // The bar itself becomes white, or its edges would stay behind as a black frame.
    const levels: number[] = [];
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 3) levels.push(v[y * w + x]);
    const bar = levels.sort((a, b) => a - b)[levels.length >> 1] ?? 0;
    for (let y = Math.max(0, y0 - 2); y < Math.min(h, y1 + 2); y++) for (let x = Math.max(0, x0 - 2); x < Math.min(w, x1 + 2); x++) {
      const edge = y < y0 || y >= y1 || x < x0 || x >= x1;
      v[y * w + x] = edge ? 255 : 255 - (Math.max(0, v[y * w + x] - bar - 12) / Math.max(1, 243 - bar)) * 255;
    }
    found = true;
  }
  if (found) put();
}

/** Compare each dot with the paper around it, so shadows and faded print stop mattering. */
function flatten(c: HTMLCanvasElement) {
  const { width: w, height: h } = c;
  const { v, put } = greys(c);
  const r = Math.max(8, Math.round(w / 40));
  const area = new Float64Array((w + 1) * (h + 1)); // running sums make the average of any box instant
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      line += v[y * w + x];
      area[(y + 1) * (w + 1) + x + 1] = area[y * (w + 1) + x + 1] + line;
    }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      const mean = (area[y1 * (w + 1) + x1] - area[y0 * (w + 1) + x1] - area[y1 * (w + 1) + x0] + area[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      v[y * w + x] = ((v[y * w + x] / Math.max(1, mean) - 0.55) / 0.4) * 255;
    }
  put();
}

/** Bring photos to a size and contrast the reader handles well. */
async function prepare(source: Blob | HTMLCanvasElement, look: Look): Promise<HTMLCanvasElement> {
  // createImageBitmap applies the phone's rotation flag for us.
  const img = source instanceof Blob ? await createImageBitmap(source, { imageOrientation: "from-image" }) : source;
  const scale = Math.min(3, Math.max(1500 / img.width, 1), 3200 / Math.max(img.width, img.height));
  const draw = (by: number, box: Box) => {
    const c = document.createElement("canvas");
    c.width = Math.round(box.w * by);
    c.height = Math.round(box.h * by);
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, -box.x * by, -box.y * by, img.width * by, img.height * by);
    return c;
  };
  const all = { x: 0, y: 0, w: img.width, h: img.height };
  const whole = draw(scale, all);
  const cut = look === "paper" ? findPaper(whole) : { x: 0, y: 0, w: whole.width, h: whole.height };
  const paper = { x: cut.x / scale, y: cut.y / scale, w: cut.w / scale, h: cut.h / scale };
  const out = cut.w === whole.width && cut.h === whole.height ? whole : draw(scale, paper);
  invertBars(out);
  flatten(out);
  if (tableLines(out, false) < 3) return out;
  // An invoice with a ruled table is a full page of small print, so its points and commas need more dots.
  const fine = draw(Math.min(4, Math.max(scale, 2200 / paper.w), 3200 / Math.max(paper.w, paper.h)), paper);
  invertBars(fine);
  flatten(fine);
  tableLines(fine, true);
  return fine;
}

/** Turn a picture by a quarter, half or three quarters. */
function turn(c: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const out = document.createElement("canvas");
  const side = degrees % 180 !== 0;
  out.width = side ? c.height : c.width;
  out.height = side ? c.width : c.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  g.translate(out.width / 2, out.height / 2);
  g.rotate((degrees * Math.PI) / 180);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}

const paths = () => ({ workerPath: assets("vendor/tesseract/worker.min.js"), corePath: assets("vendor/tesseract"), langPath: assets("vendor/tesseract") });

/** Start a reader. When a model cannot be downloaded, createWorker never answers; only its errorHandler hears about it. */
async function engine(model: string, options: Partial<WorkerOptions> = {}, mode = 1): Promise<Worker> {
  const { createWorker } = await import("tesseract.js");
  return new Promise((ok, no) => {
    createWorker(model, mode, { ...paths(), ...options, errorHandler: (e) => no(new Error(`The reader could not start: ${e}`)) }).then(ok, no);
  });
}

const SCRIPT_LANGUAGE: Record<string, string> = {
  Arabic: "ar", Bengali: "bn", Cyrillic: "ru", Devanagari: "hi", Gujarati: "gu", Gurmukhi: "pa", Greek: "el", Han: "zh", HanS: "zh", HanT: "zh", Hangul: "ko", Hebrew: "he",
  Japanese: "ja", Hiragana: "ja", Katakana: "ja", Kannada: "kn", Korean: "ko", Malayalam: "ml", Tamil: "ta", Telugu: "te", Thai: "th",
};

/** Which way up is the photo, and what kind of letters are on it? A good guess, but short bills can fool it. */
async function look(page: HTMLCanvasElement): Promise<{ degrees: number; language: string; latin: boolean }> {
  let worker: Worker | undefined;
  try {
    worker = await engine("osd", { legacyCore: true, legacyLang: true }, 0);
    const { data } = await worker.detect(page);
    return {
      degrees: data.orientation_degrees ?? 0,
      language: SCRIPT_LANGUAGE[data.script ?? ""] ?? "",
      latin: data.script === "Latin" && (data.script_confidence ?? 0) > 5,
    };
  } catch {
    return { degrees: 0, language: "", latin: false }; // too little text to tell, or no internet for this model
  } finally {
    await worker?.terminate();
  }
}

const digitsFirst = new Set(["ar", "he", "hi", "bn", "ta", "te", "kn", "ml", "gu", "pa", "th"]);

/** Other scripts, in the order to try them when the letters could not be recognised. */
const OTHER_SCRIPTS = ["hi", "zh", "th", "ar", "ko", "ja", "ta", "gu", "bn", "te", "ru", "kn", "ml", "he", "pa", "el"];

/**
 * Read the pages, starting with the English model, which also copes with most Latin letters.
 * If that shows another language, or the result does not add up, read again with the right
 * model, the right way up or a different clean-up, and keep the best.
 */
async function ocr(pages: (Blob | HTMLCanvasElement)[], progress: Progress, chosen = ""): Promise<Extraction> {
  const { PSM } = await import("tesseract.js");
  let at = 0;
  let message = "Reading the text";
  let language = chosen;
  let degrees = 0;
  // Order matters. The Hindi, Arabic and similar models drop digits ("1,245" becomes ",245"), so English
  // goes first and keeps the numbers right. Accents, Chinese, Japanese and Korean need their own model first.
  const models = (id: string) => {
    const own = LANGUAGES[id]?.model;
    if (!own || own === "eng") return "eng";
    return digitsFirst.has(id) ? `eng+${own}` : `${own}+eng`;
  };
  const pictures = async (style: Look) => (await Promise.all(pages.map((p) => prepare(p, style)))).map((c) => (degrees ? turn(c, degrees) : c));
  const start = (id: string) => engine(models(id), { logger: (m) => { if (m.status === "recognizing text") progress(message, (at + m.progress) / pages.length); } });
  let worker = await start(language);
  // A fresh engine each time. Switching languages inside one again and again corrupts its memory.
  const change = async (id: string): Promise<boolean> => {
    await worker.terminate();
    try {
      worker = await start(id);
      return true;
    } catch {
      language = ""; // no internet, most likely: the English model is already here and reads the numbers
      worker = await start("");
      return false;
    }
  };
  const seen = new WeakMap<Extraction, Parameters<typeof readNames>[0]>();
  const read = async (style: Look) => {
    const canvases = await pictures(style);
    await worker.setParameters({ tessedit_pageseg_mode: style === "paper" ? PSM.SINGLE_BLOCK : PSM.SINGLE_COLUMN, preserve_interword_spaces: "1" });
    const out: Parameters<typeof readNames>[0] = [];
    for (at = 0; at < canvases.length; at++) {
      const { data } = await worker.recognize(canvases[at], { rotateAuto: true }, { text: true, blocks: true });
      out.push({ canvas: canvases[at], text: data.text, lines: (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)) });
    }
    const x = parseBill(out.map((p) => p.text).join("\n"), "ocr", language, model);
    seen.set(x, out);
    return x;
  };
  /** The same slight turn the reader made, without reading again, so its positions fit. */
  const straighten = async (c: HTMLCanvasElement) => {
    const { data } = await worker.recognize(c, { rotateAuto: true }, { text: false, imageColor: true });
    const img = new Image();
    img.src = data.imageColor!;
    await img.decode();
    const flat = document.createElement("canvas");
    flat.width = img.width;
    flat.height = img.height;
    flat.getContext("2d")!.drawImage(img, 0, 0);
    return flat;
  };
  /** Item names in an Indian script on a bill that is otherwise English. */
  const withNames = async (x: Extraction): Promise<Extraction> => {
    const pages = seen.get(x);
    if (!pages || !x.items.length && !x.total || (x.language && x.language !== "en" && !INDIAN.includes(x.language))) return x;
    const names = await readNames(pages, straighten, async (model) => {
      const w = await engine(model);
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      return w;
    }, () => {
      message = "Reading the item names in their own language";
      progress(message);
    }).catch(() => null); // the bill itself was read; never lose it over a name
    if (!names) return x;
    const own = names.found ? parseBill(names.text, "ocr", x.language, model) : x;
    const kept = own.total === x.total || trust(own) > trust(x) ? own : x; // names must never change the money
    const unclear = names.unclear.some((w) => kept.items.some((i) => i.description.includes(w)));
    return unclear || (names.found && kept === x) ? { ...kept, issues: [...kept.issues, "Some item names were not clear. Please compare them with the bill."] } : kept;
  };
  const better = (a: Extraction, b: Extraction) => (trust(b) > trust(a) ? b : a);
  try {
    let best = await read("paper");
    const foreign = (x: Extraction) => (x.language && x.language !== "en" ? x.language : "");
    const readable = (x: Extraction) => foreign(x) !== "" || looksEnglish(x.text);
    let scripts: string[] = [];
    if (!chosen && (!readable(best) || best.certainty.total !== "labelled")) {
      message = "Checking which way up it is, and the language";
      progress(message);
      const page = (await pictures("paper"))[0];
      const seen = await look(page);
      if (!seen.latin && !readable(best)) scripts = [...new Set([seen.language, ...OTHER_SCRIPTS])].filter(Boolean);
      // "TAX INVOICE" on a Thai bill reads as English, and the rest of it as nonsense. Give its own letters a try.
      else if (seen.language && !foreign(best)) scripts = [seen.language];
      // Receipts are tall. A wide one is probably on its side, whatever the check says.
      const turns = [...new Set([seen.degrees, ...(page.width > page.height * 1.2 ? [90, 270] : []), ...(readable(best) ? [] : [180])])].filter(Boolean);
      for (const t of turns) {
        degrees = t;
        const turned = await read("paper");
        if (readable(turned) && (!readable(best) || trust(turned) > trust(best))) {
          best = turned;
          break;
        }
        degrees = 0;
      }
    }
    let found = foreign(best);
    if (!chosen && !found && scripts.length) {
      for (const [i, id] of scripts.entries()) {
        message = `Trying other languages, ${i + 1} of ${scripts.length}`;
        progress(message);
        language = id;
        if (!(await change(id))) continue;
        const own = await read("paper");
        if (billWords(own.text, id) < 2 || (readable(best) && trust(own) < trust(best))) continue;
        [best, found] = [own, id];
        break;
      }
      if (!found) {
        language = "";
        await change("");
      }
    } else if (!chosen && found && LANGUAGES[found].model) {
      language = found;
      message = `Reading it in ${LANGUAGES[found].name}`;
      progress(message);
      if (await change(found)) {
        const own = await read("paper");
        // Its own model gets names and accents right, so it wins a tie.
        best = trust(own) >= trust(best) - 0.5 ? own : best;
      }
    }
    if (trust(best) >= 3) return await withNames(best);
    message = "Checking it a second way";
    return await withNames(better(best, await read("whole")));
  } finally {
    await worker.terminate();
  }
}

const SURE = 0.88; // real words score above this, letters the network does not know score below
const NOISE = 0.5;
/** Languages PaddleOCR was not trained on, apart from the Indian ones, which `readUnsure` fills in. */
const TESSERACT_ONLY = new Set(["ko", "ar", "he", "th", "ru", "el"]);

/** The first choice: PaddleOCR finds and reads the text, and the Indian models read the words it does not know. */
const DATE_AT_END = /\d{1,2}([/.-])\d{1,2}\1\d{2,4}\s*$/;
/** On a bill known to be Hindi: is this second reading the one to believe? */
function betterInHindi(p: Piece, h?: { text: string; sure: number }): boolean {
  if (!h) return false;
  if (DATE_AT_END.test(p.text) && h.sure > 0.7 && /[\u0900-\u0963]{3}/.test(h.text)) return true; // joinReadings keeps the date
  if (/[a-z]{4}/i.test(p.text) && p.sure >= Math.max(SURE, h.sure)) return false; // an English word, read well
  const letters = h.text.match(/[\u0900-\u0963\u0970-\u097f]/g)?.length ?? 0;
  if (joinReadings(p.text, h.text) !== h.text) return h.sure > 0.7;
  if (h.sure < (p.sure < 0.8 && letters > 2 ? 0.75 : 0.9)) return false;
  return letters > 1 || (/^\d+(?:[.,/-]\d+)*$/.test(h.text) && !/^\W*\d+(?:[.,/-]\d+)*\W*$/.test(p.text));
}
/** The Hindi reader is better at the word, the main one at the date beside it: "दिनांक ।4/1/2026" and "faion 14/11/2026". */
function joinReadings(main: string, hindi: string): string {
  const m = main.match(DATE_AT_END)?.[0].trim(), word = hindi.match(/^[^\d।|]*[\u0900-\u0963\u0970-\u097f][^\d।|]*/)?.[0].trim();
  if (m && word && findDate(m)) return `${word} ${m}`;
  // "योग ।180" and "1180": the stroke is a 1 when the other reader says so too.
  const mended = hindi.replace(/[।|](?=\d)/g, "1"), end = /\d{2,}$/;
  return mended !== hindi && mended.match(end)?.[0] === main.match(end)?.[0] ? mended : hindi;
}

async function paddle(pages: (Blob | HTMLCanvasElement)[], progress: Progress, chosen: string): Promise<{ x: Extraction; sure: number }> {
  const seen: { canvas: HTMLCanvasElement; pieces: Piece[] }[] = [];
  const doubtful: string[] = [];
  const maybe: Record<string, string[]> = {};
  let weight = 0, sureness = 0, unread = false, shop = "";
  for (const [at, page] of pages.entries()) {
    const img = page instanceof Blob ? await createImageBitmap(page, { imageOrientation: "from-image" }) : page;
    const by = Math.min(1, 3000 / Math.max(img.width, img.height));
    let canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * by);
    canvas.height = Math.round(img.height * by);
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const read = (c: HTMLCanvasElement) => readPieces(c, (stage, f) => (stage === "load" ? progress("Getting the AI reader ready, only needed once", f) : progress("Reading the text", (at + f) / pages.length)));
    const score = (list: Piece[]) => list.reduce((a, p) => a + p.sure * p.w, 0) / Math.max(1, list.reduce((a, p) => a + p.w, 0));
    let { pieces, sideways } = await read(canvas);
    if (sideways || (pieces.length > 3 && score(pieces) < 0.75)) {
      progress("Checking which way up it is");
      // A page on its side was turned to the left or to the right: turn it one way, and see if it is on its head.
      const side = sideways ? 90 : 0, over = await isUpsideDown(sideways ? turn(canvas, 90) : canvas);
      if (side || over) {
        const turned = turn(canvas, side + (over ? 180 : 0));
        const again = await read(turned);
        if (!again.sideways && score(again.pieces) > score(pieces)) [canvas, pieces, sideways] = [turned, again.pieces, false];
      }
    }
    weight += pieces.reduce((a, p) => a + p.w, 0);
    sureness += pieces.reduce((a, p) => a + p.sure * p.w, 0);
    // Specks and lone marks aside, what scored low is a word in letters this network does not know.
    const unsure = pieces.filter((p) => p.sure < SURE && p.w > p.h * 0.8 && (!/[\p{L}\d]/u.test(p.text) ? !p.text || p.w > p.h * 1.5 : true) && !(p.sure > (/\d\d/.test(p.text) ? 0.6 : 0.8) && /^[\W\d]+$/.test(p.text))).sort((a, b) => b.w - a.w).slice(0, 40);
    const enough = chosen ? INDIAN.includes(chosen) : unsure.length > 0;
    if (enough && unsure.length) {
      progress("Reading the words in Indian scripts");
      // Hindi first: its own small network is quick and reads even some handwriting.
      const heard = chosen && chosen !== "hi" ? [] : await readHindi(canvas, unsure, (f) => progress("Getting the Hindi reader ready, only needed once", f)).catch(() => []);
      const letters = (s = "") => s.match(/[\u0900-\u097f]/g)?.length ?? 0;
      const sure = unsure.map((_, i) => heard[i]?.sure >= 0.9 && letters(heard[i].text) > 1);
      const isHindi = chosen === "hi" || sure.filter(Boolean).length > 1;
      // The clear words tell what kind of shop it is; that helps with the others.
      const topic = isHindi ? topicOf(heard.map((h) => h.text).join(" ")) : "";
      const mend = (h: Reading) => {
        const m = mendReading(h, topic);
        Object.assign(maybe, m.maybe);
        if (m.mended) doubtful.push(m.text);
        return m;
      };
      const hindi: Reading[] = isHindi ? heard.map(mend) : heard;
      unsure.forEach((p, i) => { if (sure[i] || (isHindi && betterInHindi(p, hindi[i]))) { sure[i] = true; if (hindi[i].sure < 0.9) doubtful.push(hindi[i].text); [p.text, p.sure] = [joinReadings(p.text, hindi[i].text), 1]; } });
      // Once we know the bill is Hindi, the Hindi reader looks at everything else too: the main one can be sure of "ISS" where 155 is written.
      if (isHindi) {
        const others = pieces.filter((p) => !unsure.includes(p)).slice(0, 120);
        const again = (await readHindi(canvas, others, () => {}).catch(() => [])).map(mend);
        others.forEach((p, i) => { if (betterInHindi(p, again[i])) { if (again[i].sure < 0.9) doubtful.push(again[i].text); [p.text, p.sure] = [joinReadings(p.text, again[i].text), 1]; } });
      }
      // On a Hindi bill the shop's name is the biggest print at the top, not simply the first line.
      const top = pieces.filter((p) => p.y < canvas.height * 0.35 && !/\d/.test(p.text) && p.text.length > 3).sort((a, b) => b.h - a.h);
      if (!at && isHindi && top[0]?.h > (top[1]?.h ?? 0) * 1.2) {
        // Its words may have been found one by one: "शिव", "मेडिकल", "स्टोर".
        const [name] = top, middle = (p: Piece) => p.y + p.h / 2;
        shop = pieces.filter((p) => p === name || (p.text && p.sure > 0.6 && p.h > name.h * 0.6 && Math.abs(middle(p) - middle(name)) < name.h * 0.4 && Math.min(Math.abs(p.x + p.w - name.x), Math.abs(name.x + name.w - p.x)) < name.h * 2)).sort((a, b) => a.x - b.x).map((p) => p.text).join(" ");
      }
      // The rest goes to the models of all Indian scripts.
      const rest = unsure.filter((_, i) => !sure[i]);
      const script = chosen || (rest.length ? (await look(canvas)).language : ""); // one script on the page: no need to try all eight
      const names = await readUnsure(rest.map((p) => cutOut(canvas, p, 64, 12)), async (model) => {
        const { PSM } = await import("tesseract.js");
        const w = await engine(model);
        await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
        return w;
      }, INDIAN.includes(script) ? script : "").catch(() => []);
      rest.forEach((p, i) => {
        const h = hindi[unsure.indexOf(p)];
        if (names[i]) [p.text, p.sure] = [names[i], 1];
        else if (isHindi && (h?.sure >= 0.65 || maybe[h?.text]?.length) && letters(h.text) > 2) {
          // Probably right, perhaps a letter off. Better than an empty box, as long as we say so.
          [p.text, p.sure] = [h.text, 0.8];
          doubtful.push(h.text);
        } else if (/\p{L}{3}/u.test(p.text)) doubtful.push(p.text);
      });
    }
    unread ||= pieces.some((p) => !p.text && p.w > p.h * 1.5);
    // A smudge often looks like some Chinese character. Without this, one of them turns a German bill Chinese.
    for (const p of pieces) p.text = p.text.replace(/[\u3040-\u30ff\u3400-\u9fff\u0900-\u0d7f]+/g, (c) => (p.sure < 0.75 || (c.length > 6 && new Set(c).size < c.length / 3) ? "" : c)).trim();
    seen.push({ canvas, pieces });
  }
  const parse = () => parseBill(seen.map(({ pieces }) => rowsOf(pieces.filter((p) => p.text && (p.sure >= NOISE || /\d/.test(p.text)))).map((r) => fixLabels(r.text)).join("\n")).join("\n"), "ocr", chosen, model);
  let x = parse();
  // The shop and the things bought are worth a closer look where the print was small: "Wireles3 hit" is "Wireless 3 White".
  const named = [x.merchant, ...x.items.map((i) => i.description)].map((n) => n.toLowerCase());
  const small = seen.flatMap(({ canvas, pieces }) => pieces.filter((p) => p.sure < SURE && /[a-z]{3}/i.test(p.text) && !/[\u0900-\u0d7f]/.test(p.text) && named.some((n) => n && (n.includes(p.text.toLowerCase()) || (n.length > 5 && p.text.toLowerCase().includes(n))))).map((p) => ({ canvas, p }))).slice(0, 8);
  if (small.length) progress("Looking closer at the small print");
  let closer = false;
  for (const { canvas, p } of small) {
    const again = await lookCloser(canvas, p).catch(() => null);
    if (!again || again.sure < SURE || again.sure < p.sure + 0.05) continue;
    for (let i = doubtful.indexOf(p.text); i >= 0; i = doubtful.indexOf(p.text)) doubtful.splice(i, 1);
    [p.text, p.sure, closer] = [again.text, again.sure, true];
  }
  if (closer) {
    // Whatever the new letters do to the sums, a total or a row that was right must not be lost for a nicer name.
    const better = parse();
    if (trust(better) >= trust(x) && better.total === x.total && better.items.length === x.items.length) x = better;
  }
  if (Object.keys(maybe).length) x.maybe = maybe;
  if (shop) Object.assign(x, { merchant: shop, certainty: { ...x.certainty, merchant: "guess" } });
  // At the top stands a shop, whatever name it carries. When the words around it are clear and the picture allows one
  // word only, take that: "अनरूर्णा मिष्ठान भंडार" is "अन्नपूर्णा मिष्ठान भंडार". The person is still asked to compare.
  const parts = x.merchant.split(" ");
  if (parts.filter((w) => maybe[w]).length === 1 && parts.length > 1) x.merchant = parts.map((w) => (maybe[w]?.length === 1 ? maybe[w][0] : w)).join(" ");
  // A shop name in letters nobody could read is worse than an empty box.
  const native = /[\u0900-\u0d7f]/.test(x.merchant);
  if (x.merchant && !native && (doubtful.some((w) => x.merchant.toLowerCase().includes(w.toLowerCase())) || sureness < weight * 0.8)) {
    Object.assign(x, { merchant: "", certainty: { ...x.certainty, merchant: "missing" } });
    x.issues.push("The shop or provider name was not clear.");
  }
  if (x.items.some((i) => doubtful.some((w) => i.description.includes(w))) || (unread && x.issues.some((i) => /add up/.test(i)))) x.issues.push("Some item names were not clear. Please compare them with the bill.");
  return { x, sure: sureness / Math.max(1, weight) };
}

async function readPhoto(pages: (Blob | HTMLCanvasElement)[], progress: Progress, chosen: string): Promise<Extraction> {
  if (TESSERACT_ONLY.has(chosen)) return ocr(pages, progress, chosen);
  const first = await paddle(pages, progress, chosen).catch(() => null); // no internet on the first visit, or too little memory
  if (first && (trust(first.x) >= 3 || (first.sure > 0.93 && first.x.certainty.total !== "missing"))) return first.x;
  // The print was not clear, or is in a script only the other reader knows. That one is slow, so it gets a try only now.
  const second = await ocr(pages, progress, chosen).catch((e) => { if (!first) throw e; return null; });
  return !first ? second! : second && trust(second) > trust(first.x) ? second : first.x;
}

/** `language` is set only when the person picked one; otherwise it is worked out from the bill. */
/** The model that checks the total. It learns from saved bills, so whoever asks for a reading brings the latest one. */
let model: TotalModel = modelWith();
export async function readBill(file: Blob, progress: Progress, language = "", latest?: TotalModel): Promise<Extraction> {
  if (latest) model = latest;
  return { ...(await readFile(file, progress, language)), reader: READER };
}

async function readFile(file: Blob, progress: Progress, language: string): Promise<Extraction> {
  const type = await sniff(file);
  if (type === "pdf") {
    progress("Opening the PDF");
    const pdf = await openPdf(file);
    const text = await pdfText(pdf);
    if (text.replace(/\s/g, "").length > 60) {
      void pdf.loadingTask.destroy();
      return parseBill(text, "pdf-text", language, model);
    }
    progress("This PDF is a scan, so reading it as a picture", 0);
    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) pages.push(await renderPage(pdf, n, 1800));
    void pdf.loadingTask.destroy();
    return readPhoto(pages, progress, language);
  }
  progress("Cleaning up the photo", 0);
  try {
    (await createImageBitmap(file)).close();
  } catch {
    throw new Error(type === "heic" ? "This browser cannot open HEIC photos. Safari can, or save the photo as JPG first." : "This picture could not be opened. It may be damaged.");
  }
  return readPhoto([file], progress, language);
}
