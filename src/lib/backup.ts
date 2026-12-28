"use client";
import { commit, getFile, TABLES, type Op, type State } from "./store";

// A backup is one JSON file holding every record and every original bill.

const toBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

export async function makeBackup(s: State): Promise<Blob> {
  const files = [];
  for (const d of s.docs) {
    const blob = await getFile(d.id);
    if (blob) files.push({ id: d.id, data: await toBase64(blob) });
  }
  return new Blob([JSON.stringify({ app: "ownly", version: 1, tables: Object.fromEntries(TABLES.map((t) => [t, s[t]])), files })], { type: "application/json" });
}

/** Adds everything in the backup; rows with the same id are replaced, others are kept. */
export async function restoreBackup(file: File): Promise<number> {
  let data: { app?: string; version?: number; tables?: Record<string, { id: string }[]>; files?: { id: string; data: string }[] };
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("That file is not a backup from this app.");
  }
  if (data?.app !== "ownly" || data.version !== 1 || !data.tables) throw new Error("That file is not a backup from this app.");
  const ops: Op[] = [];
  for (const t of TABLES) for (const row of data.tables[t] ?? []) {
    if (typeof row?.id !== "string") throw new Error("This backup is damaged, so nothing was restored.");
    ops.push({ table: t, put: row } as Op);
  }
  for (const f of data.files ?? []) {
    const [head, body] = f.data.split(",");
    const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    ops.push({ table: "files", put: { id: f.id, blob: new Blob([bytes], { type: head.match(/data:([^;]*)/)?.[1] ?? "" }) } });
  }
  await commit(ops);
  return data.tables.transactions?.length ?? 0;
}
