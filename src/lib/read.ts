"use client";
import { BASE } from "./brand";
import { parseBill } from "./parse";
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

/** Bring photos to a size and contrast the reader handles well. */
async function prepare(source: Blob | HTMLCanvasElement): Promise<HTMLCanvasElement> {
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
  const px = g.getImageData(0, 0, c.width, c.height);
  const d = px.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    d[i] = v;
    hist[v]++;
  }
  // Stretch grey thermal print so the faintest 1% is black and the paper is white.
  const total = d.length / 4;
  let lo = 0, hi = 255;
  for (let n = 0; lo < 255 && (n += hist[lo]) < total * 0.01; lo++);
  for (let n = 0; hi > 0 && (n += hist[hi]) < total * 0.3; hi--);
  const span = Math.max(40, hi - lo);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / span));
  g.putImageData(px, 0, 0);
  return c;
}

async function ocr(pages: HTMLCanvasElement[], progress: Progress): Promise<string> {
  const { createWorker, PSM } = await import("tesseract.js");
  let at = 0;
  const worker = await createWorker("eng", 1, {
    workerPath: assets("vendor/tesseract/worker.min.js"),
    corePath: assets("vendor/tesseract"),
    langPath: assets("vendor/tesseract"),
    logger: (m) => m.status === "recognizing text" && progress("Reading the text", (at + m.progress) / pages.length),
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    const out: string[] = [];
    for (; at < pages.length; at++) out.push((await worker.recognize(pages[at], { rotateAuto: true })).data.text);
    return out.join("\n");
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
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) pages.push(await prepare(await renderPage(pdf, n, 1800)));
    return parseBill(await ocr(pages, progress), "ocr");
  }
  progress("Cleaning up the photo", 0);
  let canvas: HTMLCanvasElement;
  try {
    canvas = await prepare(file);
  } catch {
    throw new Error(type === "heic" ? "This browser cannot open HEIC photos. Safari can, or save the photo as JPG first." : "This picture could not be opened. It may be damaged.");
  }
  return parseBill(await ocr([canvas], progress), "ocr");
}
