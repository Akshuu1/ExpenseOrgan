"use client";
import { useSyncExternalStore } from "react";
import { CATEGORIES } from "./categories";
import type { Category, Claim, Doc, DocLink, Item, Maintenance, Product, Recurring, Repair, Settings, Transaction, Warranty } from "./types";

// All data lives in the browser's own database (IndexedDB). A copy is kept in memory so
// screens can filter and total instantly. Every change goes through commit(), which
// writes all rows in ONE database transaction: either everything is saved or nothing is.

export type Tables = {
  transactions: Transaction;
  items: Item;
  docs: Doc;
  links: DocLink;
  products: Product;
  warranties: Warranty;
  claims: Claim;
  repairs: Repair;
  maintenance: Maintenance;
  recurring: Recurring;
  categories: Category; // only the user's own; the standard list ships with the app
  settings: Settings;
};
export type Table = keyof Tables;
export type State = { [T in Table]: Tables[T][] } & { ready: boolean; error: string };

type FileRow = { id: string; blob: Blob };
export type Op =
  | { [T in Table]: { table: T; put: Tables[T] } }[Table]
  | { table: Table; del: string }
  | { table: "files"; put: FileRow }
  | { table: "files"; del: string };

export const TABLES: Table[] = ["transactions", "items", "docs", "links", "products", "warranties", "claims", "repairs", "maintenance", "recurring", "categories", "settings"];

const empty = (): State => ({ ...(Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as State), ready: false, error: "" });
const SERVER_STATE = empty();
let state = empty();
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};

let dbPromise: Promise<IDBDatabase> | null = null;
let channel: BroadcastChannel | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const mine = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("ownly", 1);
    req.onupgradeneeded = () => [...TABLES, "files"].forEach((t) => req.result.createObjectStore(t, { keyPath: "id" }));
    req.onsuccess = () => {
      req.result.onclose = forget;
      req.result.onversionchange = () => { req.result.close(); forget(); };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  const forget = () => { if (dbPromise === mine) dbPromise = null; };
  mine.catch(forget); // a failed start must not block the next try
  return (dbPromise = mine);
}
/** Phones close the connection of an app that was in the background. Then open it again, once. */
async function begin(names: string[], mode: IDBTransactionMode = "readonly"): Promise<IDBTransaction> {
  try {
    return (await openDb()).transaction(names, mode);
  } catch {
    dbPromise = null;
    return (await openDb()).transaction(names, mode);
  }
}
const wait = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

let saves = 0;
async function load(): Promise<void> {
  try {
    const seen = saves;
    const tx = await begin(TABLES);
    const rows = await Promise.all(TABLES.map((t) => wait(tx.objectStore(t).getAll())));
    if (seen !== saves) return load(); // something was saved meanwhile, so these rows may already be old
    set({ ...(Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as unknown as State), ready: true, error: "" });
    // Another open tab changed something: reload so the two never drift apart.
    if (!channel && "BroadcastChannel" in window) {
      channel = new BroadcastChannel("ownly");
      channel.onmessage = () => void load();
    }
  } catch {
    if (state.ready && !state.error) return; // keep what is on the screen
    set({ ...empty(), ready: true, error: "This browser is blocking storage (private windows often do), so nothing you add can be saved." });
  }
}

/** Nothing went wrong and nothing was saved. The message is for the user as it is. */
export class Refused extends Error {}

/** What to tell the person when something failed. */
export function reason(e: unknown): string {
  if (e instanceof Error && e.name === "QuotaExceededError") return "This device is out of space, so that was not saved. Free some space and try again.";
  return e instanceof Refused ? e.message : `That did not work: ${e instanceof Error && e.message ? e.message : "unknown error"}`;
}

/** What must still be true in storage at the moment of saving. Another tab may have got there first. */
export interface Guard { table: Table; id: string; ok: (row: unknown) => boolean; message: string }

/** Save a group of changes together. Returns a function that undoes all of them. */
export async function commit(ops: Op[], guard?: Guard): Promise<() => Promise<unknown>> {
  if (!ops.length) return async () => {};
  const tx = await begin([...new Set([...ops.map((o) => o.table), ...(guard ? [guard.table] : [])])], "readwrite");
  const done = new Promise<void>((ok, no) => {
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => no(tx.error ?? new Error("Could not save"));
  });
  const undo: Op[] = [];
  const run = async () => {
    // Checked inside the same transaction, so two tabs can never both pass.
    if (guard && !guard.ok(await wait(tx.objectStore(guard.table).get(guard.id)))) throw new Refused(guard.message);
    for (const op of ops) {
      const os = tx.objectStore(op.table);
      const id = "put" in op ? op.put.id : op.del;
      const before = await wait(os.get(id));
      undo.unshift((before ? { table: op.table, put: before } : { table: op.table, del: id }) as Op);
      if ("put" in op) os.put(op.put);
      else os.delete(op.del);
    }
  };
  try {
    await run();
  } catch (e) {
    // Without this, the changes made before the failure would still be saved, leaving half a bill.
    done.catch(() => {});
    try { tx.abort(); } catch { /* it has already been cancelled */ }
    throw e instanceof Refused ? e : tx.error ?? e;
  }
  await done;
  saves++;

  const changed = new Map<Table, Map<string, { id: string }>>();
  for (const op of ops) {
    if (op.table === "files") continue;
    const rows = changed.get(op.table) ?? new Map((state[op.table] as { id: string }[]).map((r) => [r.id, r]));
    changed.set(op.table, rows);
    if ("put" in op) rows.set(op.put.id, op.put);
    else rows.delete(op.del);
  }
  set({ ...state, ...Object.fromEntries([...changed].map(([t, rows]) => [t, [...rows.values()]])) });
  channel?.postMessage(1);
  return () => commit(undo);
}

export async function getFile(id: string): Promise<Blob | null> {
  const row = (await wait((await begin(["files"])).objectStore("files").get(id))) as FileRow | undefined;
  return row?.blob ?? null;
}

/** Permanently remove everything, including original files. */
export async function eraseAll() {
  const names = [...TABLES, "files"];
  const tx = await begin(names, "readwrite");
  names.forEach((n) => tx.objectStore(n).clear());
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
  if ("caches" in window) await caches.delete("ownly-inbox").catch(() => false); // bills shared from another app and not read yet
  saves++;
  set({ ...empty(), ready: true });
  channel?.postMessage(1);
}

let started = false;
const subscribe = (l: () => void) => {
  listeners.add(l);
  if (!started) {
    started = true;
    void load();
  }
  return () => void listeners.delete(l);
};
export const getState = () => state;
export const useDB = (): State => useSyncExternalStore(subscribe, getState, () => SERVER_STATE);

export const newId = () => crypto.randomUUID();
export const allCategories = (s: State): Category[] => [...CATEGORIES, ...s.categories];
export const settingsOf = (s: State): Settings => s.settings[0] ?? { id: "me", name: "", currency: "INR", onboarded: false };

/** The currency a product was bought in. Changing the main currency later must not turn ₹62,000 into $62,000. */
export const currencyOf = (s: State, p: Product): string => p.currency ?? s.transactions.find((t) => t.id === p.transactionId)?.currency ?? settingsOf(s).currency;

// ---- Deleting things that own other things ----

/** Remove links to a record, and any document that no other record still uses. */
function unlinkOps(s: State, entity: DocLink["entity"], ids: string[]): Op[] {
  const gone = s.links.filter((l) => l.entity === entity && ids.includes(l.entityId));
  const stillUsed = new Set(s.links.filter((l) => !gone.includes(l)).map((l) => l.docId));
  const orphans = [...new Set(gone.map((l) => l.docId))].filter((d) => !stillUsed.has(d));
  return [...gone.map((l) => ({ table: "links" as const, del: l.id })), ...orphans.flatMap(deleteDocFile)];
}
const deleteDocFile = (id: string): Op[] => [{ table: "docs", del: id }, { table: "files", del: id }];

export const deleteDocOps = (s: State, id: string): Op[] => [...s.links.filter((l) => l.docId === id).map((l) => ({ table: "links" as const, del: l.id })), ...deleteDocFile(id)];

export function deleteTransactionOps(s: State, id: string): Op[] {
  return [
    { table: "transactions", del: id },
    ...s.items.filter((i) => i.transactionId === id).map((i) => ({ table: "items" as const, del: i.id })),
    // Products and repairs outlive the bill; they just lose the link to it.
    ...s.products.filter((p) => p.transactionId === id).map((p) => ({ table: "products" as const, put: { ...p, transactionId: "", itemId: "" } })),
    ...s.repairs.filter((r) => r.transactionId === id).map((r) => ({ table: "repairs" as const, put: { ...r, transactionId: "" } })),
    ...s.maintenance.filter((m) => m.history.some((h) => h.transactionId === id)).map((m) => ({ table: "maintenance" as const, put: { ...m, history: m.history.map((h) => (h.transactionId === id ? { ...h, transactionId: "" } : h)) } })),
    ...s.transactions.filter((t) => t.refundOf === id).map((t) => ({ table: "transactions" as const, put: { ...t, refundOf: "" } })),
    ...unlinkOps(s, "transaction", [id]),
  ];
}

/** What a bill put into other screens: the products bought on it, and a reminder no other payment uses. */
export function madeByBill(s: State, id: string) {
  const rid = s.transactions.find((t) => t.id === id)?.recurringId;
  return {
    products: s.products.filter((p) => p.transactionId === id),
    recurring: s.recurring.filter((r) => r.id === rid && s.transactions.every((t) => t.id === id || t.recurringId !== rid)),
  };
}

/** Undo a bill completely, including what it added elsewhere. Used when it was read or entered wrongly. */
export function deleteBillAndMadeOps(s: State, id: string): Op[] {
  const made = madeByBill(s, id);
  const gone = new Set(made.products.map((p) => p.id));
  return [
    ...deleteTransactionOps(s, id).filter((o) => !(o.table === "products" && "put" in o && gone.has(o.put.id))),
    ...made.products.flatMap((p) => deleteProductOps(s, p.id)).filter((o) => o.table !== "items"), // those rows are gone already
    ...made.recurring.map((r) => ({ table: "recurring" as const, del: r.id })),
  ];
}

export function deleteWarrantyOps(s: State, id: string): Op[] {
  return [{ table: "warranties", del: id }, ...s.claims.filter((c) => c.warrantyId === id).map((c) => ({ table: "claims" as const, del: c.id })), ...unlinkOps(s, "warranty", [id])];
}

/** The product and its history go; the bills that paid for it stay in your spending. */
export function deleteProductOps(s: State, id: string): Op[] {
  return [
    { table: "products", del: id },
    ...s.warranties.filter((w) => w.productId === id).flatMap((w) => deleteWarrantyOps(s, w.id)),
    ...s.repairs.filter((r) => r.productId === id).map((r) => ({ table: "repairs" as const, del: r.id })),
    ...s.maintenance.filter((m) => m.productId === id).map((m) => ({ table: "maintenance" as const, del: m.id })),
    ...unlinkOps(s, "product", [id]),
    // Its row stays on the bill, but must not be offered for Products again.
    ...s.items.filter((i) => i.id === s.products.find((p) => p.id === id)?.itemId).map((i) => ({ table: "items" as const, put: { ...i, notOwned: true } })),
  ];
}
