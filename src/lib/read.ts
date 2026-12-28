"use client";
import { BASE } from "./brand";
import { parseBill, trust } from "./parse";
import type { Extraction } from "./types";

// Reads a file on the user's own device. Nothing is uploaded, and it costs nothing to run.

export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
export const MAX_MB = 15;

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
  const [x0, x1] = band(cols, h * 0.5);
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

/** Read the pages. If the result does not add up, read them once more another way and keep the better one. */
async function ocr(pages: (Blob | HTMLCanvasElement)[], progress: Progress): Promise<Extraction> {
  const { createWorker, PSM } = await import("tesseract.js");
  let at = 0;
  let message = "Reading the text";
  const first = await Promise.all(pages.map((p) => prepare(p, "paper")));
  const worker = await createWorker("eng", 1, {
    workerPath: assets("vendor/tesseract/worker.min.js"),
    corePath: assets("vendor/tesseract"),
    langPath: assets("vendor/tesseract"),
    logger: (m) => m.status === "recognizing text" && progress(message, (at + m.progress) / pages.length),
  });
  const read = async (canvases: HTMLCanvasElement[], mode: (typeof PSM)[keyof typeof PSM]) => {
    await worker.setParameters({ tessedit_pageseg_mode: mode, preserve_interword_spaces: "1" });
    const out: string[] = [];
    for (at = 0; at < canvases.length; at++) out.push((await worker.recognize(canvases[at], { rotateAuto: true })).data.text);
    return parseBill(out.join("\n"), "ocr");
  };
  try {
    const a = await read(first, PSM.SINGLE_BLOCK);
    if (trust(a) >= 3) return a;
    message = "Checking it a second way";
    const b = await read(await Promise.all(pages.map((p) => prepare(p, "whole"))), PSM.SINGLE_COLUMN);
    return trust(b) > trust(a) ? b : a;
  } finally {
    await worker.terminate();
  }
}

export async function readBill(file: Blob, progress: Progress): Promise<Extraction> {
  const type = await sniff(file);
  if (type === "pdf") {
    progress("Opening the PDF");
    const pdf = await openPdf(file);
    const text = await pdfText(pdf);
    if (text.replace(/\s/g, "").length > 60) return parseBill(text, "pdf-text");
    progress("This PDF is a scan, so reading it as a picture", 0);
    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) pages.push(await renderPage(pdf, n, 1800));
    return ocr(pages, progress);
  }
  progress("Cleaning up the photo", 0);
  try {
    (await createImageBitmap(file)).close();
  } catch {
    throw new Error(type === "heic" ? "This browser cannot open HEIC photos. Safari can, or save the photo as JPG first." : "This picture could not be opened. It may be damaged.");
  }
  return ocr([file], progress);
}
