"use client";
import type { Worker, WorkerOptions } from "tesseract.js";
import { BASE } from "./brand";
import { INDIAN, readNames } from "./names";
import { parseBill, trust } from "./parse";
import type { Extraction } from "./types";
import { billWords, LANGUAGES, looksEnglish } from "./words";

// Reads a file on the user's own device. Nothing is uploaded, and it costs nothing to run.

export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const MAX_MB = 15;

/** Raise this whenever reading gets better, so bills read by an older version are offered a new reading. */
const READER = 6;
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
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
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
function cutPaper(c: HTMLCanvasElement): HTMLCanvasElement {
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
  if (x1 - x0 < w * 0.2 || y1 - y0 < h * 0.2) return c; // no clear sheet of paper: keep everything
  const out = document.createElement("canvas");
  out.width = x1 - x0;
  out.height = y1 - y0;
  out.getContext("2d", { willReadFrequently: true })!.drawImage(c, -x0, -y0);
  return out;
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
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const out = look === "paper" ? cutPaper(c) : c;
  flatten(out);
  return out;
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
    const x = parseBill(out.map((p) => p.text).join("\n"), "ocr", language);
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
    const own = names.found ? parseBill(names.text, "ocr", x.language) : x;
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
    if (!chosen && !found && !readable(best)) {
      for (const [i, id] of scripts.entries()) {
        message = `Trying other languages, ${i + 1} of ${scripts.length}`;
        progress(message);
        language = id;
        if (!(await change(id))) continue;
        const own = await read("paper");
        if (billWords(own.text, id) < 2) continue;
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

/** `language` is set only when the person picked one; otherwise it is worked out from the bill. */
export const readBill = async (file: Blob, progress: Progress, language = ""): Promise<Extraction> => ({ ...(await readFile(file, progress, language)), reader: READER });

async function readFile(file: Blob, progress: Progress, language: string): Promise<Extraction> {
  const type = await sniff(file);
  if (type === "pdf") {
    progress("Opening the PDF");
    const pdf = await openPdf(file);
    const text = await pdfText(pdf);
    if (text.replace(/\s/g, "").length > 60) return parseBill(text, "pdf-text", language);
    progress("This PDF is a scan, so reading it as a picture", 0);
    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) pages.push(await renderPage(pdf, n, 1800));
    return ocr(pages, progress, language);
  }
  progress("Cleaning up the photo", 0);
  try {
    (await createImageBitmap(file)).close();
  } catch {
    throw new Error(type === "heic" ? "This browser cannot open HEIC photos. Safari can, or save the photo as JPG first." : "This picture could not be opened. It may be damaged.");
  }
  return ocr([file], progress, language);
}
