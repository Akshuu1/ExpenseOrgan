"use client";
import { FileSpreadsheet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BillRow } from "@/components/lists";
import { Button, Check, Notice, Page, Pick, say, useBusy } from "@/components/ui";
import { duplicateIds } from "@/lib/duplicates";
import { buildRows, guessMapping, readSheet, TARGETS, type Mapping, type Target } from "@/lib/import";
import { taughtBill } from "@/lib/learned";
import { allCategories, commit, newId, settingsOf, useDB } from "@/lib/store";

export default function Import() {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const [sheet, setSheet] = useState<{ name: string; rows: string[][] } | null>(null);
  const [map, setMap] = useState<Mapping>({});
  const [skip, setSkip] = useState(true);
  const [error, setError] = useState("");

  const result = useMemo(() => {
    if (!sheet || map.date === undefined || map.total === undefined) return null;
    const rows = buildRows(sheet.rows.slice(1), map, allCategories(db), settingsOf(db).currency, newId, (shop) => taughtBill(db, shop)?.categoryId);
    const good = rows.flatMap((r) => (r.tx ? [r.tx] : []));
    const dupes = duplicateIds(db, good);
    return { good, dupes, bad: rows.filter((r) => r.error) };
  }, [sheet, map, db]);

  const open = (file?: File) => run(async () => {
    if (!file) return;
    setError("");
    try {
      const rows = await readSheet(file);
      if (rows.length < 2) throw new Error("empty");
      setSheet({ name: file.name, rows });
      setMap(guessMapping(rows[0]));
    } catch (e) {
      setError(e instanceof Error && e.message === "empty" ? "That file has no rows under its headings." : "That file could not be read. Save it as CSV or XLSX and try again.");
    }
  });
  const chosen = result ? result.good.filter((t) => !(skip && result.dupes.has(t.id))) : [];

  return (
    <Page narrow title="Import a spreadsheet">
      <p className="-mt-3 mb-6 max-w-[62ch] text-soft">CSV or Excel, with headings in the first row. Dates are read day first, so 05/12 is 5 December.</p>
      <label className="btn btn-main cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-blue"><FileSpreadsheet size={20} aria-hidden />{sheet ? "Choose another file" : "Choose a file"}<input type="file" accept=".csv,.xlsx,text/csv" className="sr-only" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {error && <div className="mt-4"><Notice tone="red">{error}</Notice></div>}
      {sheet && <>
        <h2 className="mt-8 text-xl">Match the columns in {sheet.name}</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {(Object.keys(TARGETS) as Target[]).map((t) => <Pick key={t} label={TARGETS[t] + (t === "date" || t === "total" ? " (needed)" : "")} value={String(map[t] ?? "")} onChange={(v) => setMap({ ...map, [t]: v === "" ? undefined : Number(v) })} options={[["", "Not in this file"], ...sheet.rows[0].map((h, i) => [String(i), h || `Column ${i + 1}`] as const)]} />)}
        </div>
        {!result ? <p className="mt-6 font-semibold">Pick the date and amount columns to see a preview.</p> : <>
          <h2 className="mt-8 text-xl">{chosen.length} ready to import</h2>
          {result.dupes.size > 0 && <Check label={`Skip ${result.dupes.size} that look like records you already have`} checked={skip} onChange={setSkip} />}
          {result.bad.length > 0 && <details className="mt-2 rounded-xl bg-yellow px-4 py-1 text-on-yellow"><summary className="flex min-h-11 items-center font-semibold">{result.bad.length} rows will be left out</summary><ul className="max-h-60 overflow-auto pb-3">{result.bad.map((r) => <li key={r.line}>Row {r.line}: {r.error}</li>)}</ul></details>}
          <div className="rows pointer-events-none -mx-2 mt-3" inert>{chosen.slice(0, 5).map((t) => <BillRow key={t.id} t={t} />)}</div>
          {chosen.length > 5 && <p className="mt-2 text-soft">and {chosen.length - 5} more</p>}
          <Button look="main" className="mt-6" disabled={busy || !chosen.length} onClick={() => run(async () => { const undo = await commit(chosen.map((put) => ({ table: "transactions", put }))); router.push("/transactions"); say(`${chosen.length} records imported`, undo); })}>Import {chosen.length} records</Button>
        </>}
      </>}
    </Page>
  );
}
