"use client";
import { ACCEPT, MAX_MB, readBill, sha256, sniff } from "./read";
import { commit, getFile, getState, newId, type Op } from "./store";
import { totalModel } from "./training";
import type { Doc, DocLink } from "./types";

const TYPES = { pdf: "application/pdf", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };

async function check(file: File): Promise<keyof typeof TYPES> {
  if (!file.size) throw new Error(`${file.name} is empty.`);
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_MB} MB. Try a smaller photo or PDF.`);
  const type = await sniff(file);
  if (!type) throw new Error(`${file.name} is not a PDF or a photo (JPG, PNG, WebP or HEIC).`);
  return type;
}

/** Build the changes that store a file and attach it to a record. */
export async function attachOps(files: File[], entity: DocLink["entity"], entityId: string): Promise<Op[]> {
  const ops: Op[] = [];
  for (const file of files) {
    const type = await check(file);
    const id = newId();
    const doc: Doc = { id, name: file.name, mime: TYPES[type], size: file.size, hash: await sha256(file), uploadedAt: new Date().toISOString(), status: "saved", extraction: null };
    ops.push({ table: "docs", put: doc }, { table: "files", put: { id, blob: new Blob([file], { type: TYPES[type] }) } }, { table: "links", put: { id: newId(), docId: id, entity, entityId } });
  }
  return ops;
}

/**
 * Read a new bill and keep it, waiting for review. The original is saved even when reading
 * fails, so a bad photo never costs someone their bill.
 */
export async function takeIn(file: File, progress: (m: string, f?: number) => void): Promise<{ docId: string; again: boolean; problem: string }> {
  const type = await check(file);
  const hash = await sha256(file);
  const same = getState().docs.find((d) => d.hash === hash && d.status === "review");
  if (same) return { docId: same.id, again: true, problem: "" };
  const id = newId();
  let problem = "";
  const extraction = await readBill(file, progress, "", totalModel(getState())).catch((e: unknown) => {
    problem = e instanceof Error ? e.message : "This bill could not be read.";
    return null;
  });
  const doc: Doc = { id, name: file.name || "Bill", mime: TYPES[type], size: file.size, hash, uploadedAt: new Date().toISOString(), status: "review", extraction };
  await commit([{ table: "docs", put: doc }, { table: "files", put: { id, blob: new Blob([file], { type: TYPES[type] }) } }]);
  return { docId: id, again: false, problem };
}

/** Read a waiting bill once more, in the language the person picked. Returns a way to undo it. */
export async function readAgain(doc: Doc, language: string, progress: (m: string, f?: number) => void) {
  const file = await getFile(doc.id);
  if (!file) throw new Error("the original is missing on this device");
  const extraction = await readBill(file, progress, language, totalModel(getState()));
  return commit([{ table: "docs", put: { ...doc, extraction } }]);
}

/** Read a saved record's bill afresh. The record stays until the new reading is checked and saved. */
export async function readSavedAgain(doc: Doc, recordId: string, progress: (m: string, f?: number) => void): Promise<string> {
  const waiting = getState().docs.find((d) => d.replaces === recordId && d.status === "review");
  if (waiting) return waiting.id;
  const file = await getFile(doc.id);
  if (!file) throw new Error("the original is missing on this device");
  const extraction = await readBill(file, progress, "", totalModel(getState()));
  const id = newId();
  await commit([{ table: "docs", put: { ...doc, id, status: "review", extraction, replaces: recordId, uploadedAt: new Date().toISOString() } }, { table: "files", put: { id, blob: file } }]);
  return id;
}
export { ACCEPT };
