"use client";
import { ChevronRight, Download, Files, FlaskConical, GraduationCap, HardDriveDownload, Shapes, ShieldCheck, Smartphone, Trash2, Upload, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Dialog, Notice, Page, Pick, say, Text, useBusy } from "@/components/ui";
import { Act, Fold, Group, Line, ROW } from "@/components/setting-rows";
import { Appearance } from "@/components/appearance";
import { useInstall } from "@/components/install";
import { Learning } from "@/components/learning";
import { makeBackup, restoreBackup } from "@/lib/backup";
import { today } from "@/lib/dates";
import { download } from "@/lib/files";
import { CURRENCY_CHOICES } from "@/lib/money";
import { sampleData } from "@/lib/sample";
import { currencyOf, allCategories, commit, deleteDocOps, eraseAll, newId, settingsOf, TABLES, useDB, type Op } from "@/lib/store";

const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function SettingsPage() {
  const db = useDB();
  const me = settingsOf(db);
  const [busy, run] = useBusy();
  const [name, setName] = useState(me.name);
  const [cat, setCat] = useState({ name: "", parentId: "" });
  const [erase, setErase] = useState(false);
  const [word, setWord] = useState("");
  const [safe, setSafe] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const cats = allCategories(db);
  const demo = TABLES.flatMap((t) => db[t].filter((r) => r.id.startsWith("demo-")).map((r): Op => ({ table: t, del: r.id })));
  const put = (p: Partial<typeof me>) => run(async () => say("Saved", await commit([{ table: "settings", put: { ...me, onboarded: true, ...p } }])));

  /** Products and reminders saved before they had their own currency keep the one they were typed in. */
  const changeCurrency = (currency: string) => run(async () => {
    const ops: Op[] = [{ table: "settings", put: { ...me, onboarded: true, currency } }];
    for (const p of db.products) if (!p.currency) ops.push({ table: "products", put: { ...p, currency: currencyOf(db, p) } });
    for (const r of db.recurring) if (!r.currency) ops.push({ table: "recurring", put: { ...r, currency: me.currency } });
    say("Saved", await commit(ops));
  });

  useEffect(() => { navigator.storage?.persisted?.().then(setSafe).catch(() => {}); }, []);

  const install = useInstall();
  const addCat = () => run(async () => {
    const n = cat.name.trim();
    if (!n) return say("Type a name for the category first.");
    if (cats.some((c) => c.name.toLowerCase() === n.toLowerCase() && (c.parentId ?? "") === cat.parentId)) return say("You already have that category.");
    say(`${n} added`, await commit([{ table: "categories", put: { id: `my-${newId()}`, name: n, parentId: cat.parentId || null, custom: true } }]));
    setCat({ ...cat, name: "" });
  });
  /** Records in a deleted category move up to its group, never into nothing. */
  const removeCat = (id: string) => run(async () => {
    const gone = [id, ...db.categories.filter((c) => c.parentId === id).map((c) => c.id)];
    const to = db.categories.find((c) => c.id === id)?.parentId ?? "other/miscellaneous";
    const ops: Op[] = gone.map((del) => ({ table: "categories", del }));
    for (const t of ["transactions", "items", "products", "recurring"] as const) for (const r of db[t]) if (gone.includes(r.categoryId)) ops.push({ table: t, put: { ...r, categoryId: to } } as Op);
    say("Category deleted", await commit(ops));
  });

  return (
    <Page narrow title="Settings">
      <Group title="General">
        <Fold icon={UserRound} title="Name and currency" value={[me.name, me.currency].filter(Boolean).join(", ")}>
          <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); void put({ name: name.trim() }); }}>
            <Text label="Name" value={name} onChange={setName} />
            <Pick label="Main currency" value={me.currency} onChange={changeCurrency} options={CURRENCY_CHOICES} />
            <Button type="submit" disabled={busy || name.trim() === me.name}>Save name</Button>
          </form>
          <p className="mt-2 text-sm text-soft">Records keep the currency they were made in. Totals only count your main currency.</p>
        </Fold>
        <Appearance />
        {install.way !== "installed" && <Act icon={Smartphone} title="Install the app" note="Open it from your home screen" onClick={install.start} />}
      </Group>
      {install.guide}

      <Group title="Your data">
        <Fold id="backup" icon={HardDriveDownload} title="Backup" value="Save or restore a copy">
          <p className="mb-4 max-w-[62ch]">Your records and bills live only in this browser. Clearing its data deletes them, so keep a backup file somewhere safe. It is not encrypted, so treat it like the bills themselves.</p>
          <div className="flex flex-wrap gap-2">
            <Button look="main" disabled={busy} onClick={() => run(async () => { await download(await makeBackup(db), `keepkaro-backup-${today()}.json`); })}><Download size={18} aria-hidden />Download backup</Button>
            <label className="btn btn-line cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-blue"><Upload size={18} aria-hidden />Restore a backup
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => { setError(""); try { say(`Restored ${await restoreBackup(f)} records`); } catch (x) { setError(x instanceof Error ? x.message : "That backup could not be restored."); } }); }} />
            </label>
            {safe === false && <Button onClick={() => run(async () => { const ok = await navigator.storage.persist(); setSafe(ok); say(ok ? "This browser will keep your data." : "The browser said no. Installing the app usually fixes this."); })}>Ask browser to keep my data</Button>}
          </div>
          {error && <div className="mt-4"><Notice tone="red">{error}</Notice></div>}
        </Fold>
        <Fold icon={Shapes} title="Your categories" value={db.categories.length ? `${db.categories.length} added` : "None added"}>
          <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); void addCat(); }}>
            <Text label="New category" value={cat.name} onChange={(n) => setCat({ ...cat, name: n })} placeholder="Pet food" />
            <Pick label="Inside" value={cat.parentId} onChange={(parentId) => setCat({ ...cat, parentId })} options={[["", "A group of its own"], ...cats.filter((c) => !c.parentId).map((c) => [c.id, c.name] as const)]} />
            <Button type="submit" disabled={busy}>Add</Button>
          </form>
          {db.categories.length > 0 && <ul className="rows mt-4">{db.categories.map((c) => <li key={c.id} className="flex min-h-12 items-center justify-between"><span><b>{c.name}</b> <span className="text-soft">{c.parentId ? `in ${cats.find((x) => x.id === c.parentId)?.name ?? "Other"}` : ""}</span></span><Button look="text" aria-label={`Delete ${c.name}`} disabled={busy} onClick={() => removeCat(c.id)}><Trash2 size={18} aria-hidden /></Button></li>)}</ul>}
        </Fold>
        <Fold icon={Files} title="Stored bills" value={db.docs.length ? `${db.docs.length} ${db.docs.length === 1 ? "file" : "files"}, ${size(db.docs.reduce((a, d) => a + d.size, 0))}` : "No files yet"}>
          {!db.docs.length ? <p className="text-soft">No files yet.</p> : <>
            <p className="text-soft">Deleting one here keeps the record it belongs to.</p>
            <ul className="rows mt-2 max-h-96 overflow-auto">{[...db.docs].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).map((d) => {
              const link = db.links.find((l) => l.docId === d.id);
              const href = d.status === "review" ? `/review?doc=${d.id}` : link?.entity === "transaction" ? `/transactions/view?id=${link.entityId}` : link?.entity === "product" ? `/products/view?id=${link.entityId}` : "";
              return <li key={d.id} className="flex min-h-12 items-center justify-between gap-3"><span className="min-w-0 truncate">{href ? <Link className="link" href={href}>{d.name}</Link> : d.name} <span className="text-soft">{size(d.size)}</span></span><Button look="text" aria-label={`Delete ${d.name}`} disabled={busy} onClick={() => run(async () => say("File deleted", await commit(deleteDocOps(db, d.id))))}><Trash2 size={18} aria-hidden /></Button></li>;
            })}</ul>
          </>}
        </Fold>
        <Fold icon={GraduationCap} title="Learning from your bills" value={me.learning === false ? "Off" : "On"}>
          <Learning />
        </Fold>
      </Group>

      <Group title="More">
        {demo.length ? <Act icon={FlaskConical} title="Remove sample records" note="Your own records stay" disabled={busy} onClick={() => run(async () => say("Sample records removed", await commit(demo)))} /> : <Act icon={FlaskConical} title="Add sample records" note="See the app filled in" disabled={busy} onClick={() => run(async () => say("Sample records added", await commit(sampleData())))} />}
        <Link href="/privacy" className={ROW}><Line icon={ShieldCheck} title="Privacy" note="What is kept, and where" /><ChevronRight size={20} aria-hidden className="shrink-0 text-soft" /></Link>
        <Act red icon={Trash2} title="Delete all my data" note="All records, products and bills" onClick={() => setErase(true)} />
      </Group>
      {erase && <Dialog title="Delete everything?" onClose={() => { setErase(false); setWord(""); }}>
        <p>{db.transactions.length} records, {db.products.length} products and {db.docs.length} files will be gone for good. This cannot be undone.</p>
        <Text wrap="mt-4" label="Type DELETE to confirm" value={word} onChange={setWord} autoComplete="off" />
        <div className="mt-5 flex gap-2"><Button look="red" disabled={busy || word.trim().toUpperCase() !== "DELETE"} onClick={() => run(async () => { await eraseAll(); setErase(false); setWord(""); say("Everything has been deleted."); })}>Delete everything</Button><Button onClick={() => { setErase(false); setWord(""); }}>Keep my data</Button></div>
      </Dialog>}
    </Page>
  );
}
