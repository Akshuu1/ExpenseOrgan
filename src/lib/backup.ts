"use client";
import { commit, getFile, TABLES, type Op, type State, type Table } from "./store";

// A backup is a text file with one JSON value on each line. The first line holds every record, and each
// line after it holds one original bill. Written and read a line at a time, so a phone never needs
// room for all the photos at once. The first version of the app wrote one big JSON value; that still opens.

const NOT_OURS = "That file is not a backup from this app.";
const DAMAGED = "This backup is damaged, so nothing was restored.";

const toBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

export async function makeBackup(s: State): Promise<Blob> {
  const parts: Blob[] = [];
  for (const d of s.docs) {
    const blob = await getFile(d.id);
    if (blob) parts.push(new Blob(["\n", JSON.stringify({ id: d.id, data: await toBase64(blob) })]));
  }
  const head = JSON.stringify({ app: "ownly", version: 2, files: parts.length, tables: Object.fromEntries(TABLES.map((t) => [t, s[t]])) });
  return new Blob([head, ...parts], { type: "application/json" });
}

type Check = (v: unknown) => boolean;
const text: Check = (v) => typeof v === "string";
const number: Check = (v) => Number.isFinite(v);
const flag: Check = (v) => typeof v === "boolean";
const date: Check = (v) => v === "" || (typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v));
const one = (...of: string[]): Check => (v) => of.includes(v as string);
const list = (of: Check): Check => (v) => Array.isArray(v) && v.every(of);
const shape = (of: Record<string, Check>): Check => (v) => !!v && typeof v === "object" && Object.entries(of).every(([k, ok]) => ok((v as Record<string, unknown>)[k]));
const maybe = (of: Check): Check => (v) => v === undefined || of(v);
const currency: Check = (v) => typeof v === "string" && /^[A-Z]{3}$/.test(v);
const texts = (...names: string[]) => Object.fromEntries(names.map((n) => [n, text]));
const numbers = (...names: string[]) => Object.fromEntries(names.map((n) => [n, number]));
const kind = one("product", "consumable", "food", "service", "fee", "utility", "other");

/** What every row must have for the screens to be able to show it. One bad row could otherwise break the whole app. */
const ROWS: Record<Table, Check> = {
  transactions: shape({ ...texts("title", "merchant", "gstin", "invoiceNo", "categoryId", "payMethod", "period", "notes", "recurringId", "refundOf", "createdAt"), ...numbers("subtotal", "discount", "tax", "charges", "roundOff", "total", "amountPaid"), date, dueDate: date, currency, type: one("purchase", "expense", "refund", "credit"), payStatus: one("paid", "partial", "unpaid"), payments: maybe(list(shape({ amount: number, method: text, date }))) }),
  items: shape({ ...texts("transactionId", "description", "categoryId", "unit"), ...numbers("line", "qty", "unitPrice", "discount", "tax", "total"), kind }),
  docs: shape({ ...texts("name", "mime", "hash", "uploadedAt"), size: number, status: one("review", "saved") }),
  links: shape({ ...texts("docId", "entityId"), entity: one("transaction", "product", "warranty") }),
  products: shape({ ...texts("name", "brand", "model", "serial", "categoryId", "seller", "transactionId", "itemId", "notes", "createdAt"), purchaseDate: date, price: number, currency: maybe(currency), status: one("owned", "sold", "disposed") }),
  warranties: shape({ ...texts("productId", "provider", "coverage", "exclusions"), type: one("manufacturer", "extended", "seller", "other"), start: date, end: date, verified: flag, remindDays: list(number) }),
  claims: shape({ ...texts("warrantyId", "reference", "description"), date, resolvedOn: date, status: one("pending", "resolved", "rejected") }),
  repairs: shape({ ...texts("productId", "transactionId", "provider", "problem", "work", "parts"), date }),
  maintenance: shape({ ...texts("productId", "title"), ...numbers("everyMonths", "remindDays"), nextDue: date, history: list(shape({ date, note: text, transactionId: text })) }),
  recurring: shape({ ...texts("title", "merchant", "categoryId"), ...numbers("amount", "customDays", "remindDays"), currency: maybe(currency), frequency: one("weekly", "monthly", "quarterly", "halfyearly", "yearly", "custom"), start: date, nextDue: date, active: flag }),
  categories: shape({ name: text, parentId: (v) => v === null || text(v) }),
  settings: shape({ name: text, currency, onboarded: flag }),
};
const READING = shape({
  ...texts("text", "docType", "merchant", "gstin", "invoiceNo", "period", "payMethod", "categoryId"), ...numbers("subtotal", "discount", "tax", "roundOff", "total"),
  engine: one("pdf-text", "ocr", "none"), date, dueDate: date, certainty: shape({}), issues: list(text),
  items: list(shape({ ...texts("description", "categoryId", "unit", "serial"), ...numbers("qty", "unitPrice", "total", "warrantyMonths"), kind, check: flag })),
});
const FILE = shape({ id: text, data: (v) => typeof v === "string" && /^data:[^,]*;base64,/.test(v) });
/** Only what the app itself stores. A web page dressed up as a bill must never open as part of this site. */
const KINDS = /^(application\/pdf|image\/(jpeg|png|webp|heic))$/;

type Head = { app?: string; version?: number; tables?: Record<string, { id: string }[]>; files?: unknown };

/** The changes for all rows of a backup, or an error when one of them could not be shown later. */
export function rowOps(tables: NonNullable<Head["tables"]>): Op[] {
  const ops: Op[] = [];
  for (const t of TABLES) {
    const rows = tables[t] ?? [];
    if (!Array.isArray(rows)) throw new Error(DAMAGED);
    for (const row of rows) {
      if (typeof row?.id !== "string" || !row.id || !ROWS[t](row)) throw new Error(DAMAGED);
      // A reading can be made again from the original, so a bad one is not worth losing the bill over.
      const put = t === "docs" && !READING((row as { extraction?: unknown }).extraction) ? { ...row, extraction: null } : row;
      ops.push({ table: t, put } as Op);
    }
  }
  return ops;
}

function fileOp(f: unknown): Op {
  if (!FILE(f)) throw new Error(DAMAGED);
  const { id, data } = f as { id: string; data: string };
  const at = data.indexOf(",");
  const type = data.slice(5, data.indexOf(";"));
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(data.slice(at + 1)), (c) => c.charCodeAt(0));
  } catch {
    throw new Error(DAMAGED);
  }
  return { table: "files", put: { id, blob: new Blob([bytes], { type: KINDS.test(type) ? type : "application/octet-stream" }) } };
}

async function* linesOf(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().getReader();
  const decode = new TextDecoder();
  let parts: string[] = []; // the pieces of a line that has not ended yet
  for (;;) {
    const { done, value } = await reader.read();
    const bits = decode.decode(value, { stream: !done }).split("\n");
    for (const b of bits.slice(0, -1)) {
      yield parts.join("") + b;
      parts = [];
    }
    parts.push(bits.at(-1)!);
    if (done) break;
  }
  yield parts.join("");
}

/** Adds everything in the backup; rows with the same id are replaced, others are kept. */
export async function restoreBackup(file: File): Promise<number> {
  const parse = (line: string, problem: string) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new Error(problem);
    }
  };
  let head: Head | null = null;
  const ops: Op[] = [];
  let found = 0;
  for await (const line of linesOf(file)) {
    if (head) {
      if (!line.trim()) continue;
      ops.push(fileOp(parse(line, DAMAGED)));
      found++;
      continue;
    }
    head = parse(line, NOT_OURS) as Head;
    if (head?.app !== "ownly" || !head.tables || typeof head.tables !== "object") throw new Error(NOT_OURS);
    if (head.version !== 1 && head.version !== 2) throw new Error("This backup was made by a newer version of the app. Reload this page and try again.");
    ops.push(...rowOps(head.tables));
    if (head.version === 1) ops.push(...((head.files ?? []) as unknown[]).map(fileOp));
  }
  if (head?.version === 2 && found !== head.files) throw new Error("This backup is not complete, so nothing was restored. Try copying the file again.");
  await commit(ops);
  return head?.tables?.transactions?.length ?? 0;
}
