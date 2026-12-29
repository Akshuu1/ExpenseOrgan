"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DocView } from "@/components/doc-view";
import { WARRANTY_TAG } from "@/components/lists";
import { ProductPhoto } from "@/components/product-photo";
import { Files } from "@/components/record-form";
import { Amount, Area, Button, Check, Dialog, Empty, LinkButton, Page, Pick, say, Section, Tag, Text, useBusy } from "@/components/ui";
import { categoryName } from "@/lib/categories";
import { addDays, addMonths, daysBetween, pretty, relative, today } from "@/lib/dates";
import { blankTransaction } from "@/lib/import";
import { attachOps } from "@/lib/intake";
import { money, toPaise } from "@/lib/money";
import { warrantyStatus } from "@/lib/reminders";
import { costOfOwning } from "@/lib/reports";
import { allCategories, commit, currencyOf, deleteDocOps, deleteProductOps, deleteWarrantyOps, newId, settingsOf, useDB, type Op, type State } from "@/lib/store";
import type { Claim, Maintenance, Product, Repair, Warranty } from "@/lib/types";

type Open = { kind: "warranty"; row?: Warranty } | { kind: "claim"; warranty: Warranty; row?: Claim } | { kind: "repair"; row?: Repair } | { kind: "plan"; row?: Maintenance } | { kind: "done"; row: Maintenance } | null;

export default function ViewProduct() {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const [open, setOpen] = useState<Open>(null);
  const id = useSearchParams().get("id");
  const p = db.products.find((x) => x.id === id);
  if (!p) return <Page title="Product"><Empty title="This product is not here" action={<LinkButton href="/products">All products</LinkButton>}>It may have been deleted, or added on another device.</Empty></Page>;

  const currency = currencyOf(db, p);
  const m = (n: number) => money(n, currency);
  const cost = costOfOwning(db, p.id);
  const bill = db.transactions.find((t) => t.id === p.transactionId);
  const warranties = db.warranties.filter((w) => w.productId === p.id).sort((a, b) => a.end.localeCompare(b.end));
  const repairs = db.repairs.filter((r) => r.productId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const plans = db.maintenance.filter((x) => x.productId === p.id);
  const ids = (entity: string, of: string[]) => db.links.filter((l) => l.entity === entity && of.includes(l.entityId)).map((l) => l.docId);
  const own = new Set(ids("product", [p.id]));
  const docs = db.docs.filter((d) => own.has(d.id) || ids("warranty", warranties.map((w) => w.id)).includes(d.id) || (bill && ids("transaction", [bill.id]).includes(d.id)));
  const facts = ([["Brand", p.brand], ["Model", p.model], ["Serial number", p.serial], ["Category", categoryName(allCategories(db), p.categoryId)], ["Bought", p.purchaseDate && pretty(p.purchaseDate)], ["From", p.seller], ["Bill", bill && <Link className="link" href={`/transactions/view?id=${bill.id}`}>{bill.title}</Link>], ["Notes", p.notes && <span className="whitespace-pre-wrap">{p.notes}</span>]] as [string, ReactNode][]).filter(([, v]) => v);
  const act = (text: string, ops: Op[]) => run(async () => say(text, await commit(ops)));
  const addBtn = (label: string, o: Open) => <Button look="text" onClick={() => setOpen(o)}><Plus size={18} aria-hidden />{label}</Button>;

  return (
    <Page title={p.name} actions={<>
      <LinkButton href={`/products/edit?id=${p.id}`}><Pencil size={18} aria-hidden />Edit</LinkButton>
      <Button disabled={busy} onClick={() => run(async () => { const undo = await commit(deleteProductOps(db, p.id)); router.replace("/products"); say("Product deleted. Its bills are kept.", undo); })}><Trash2 size={18} aria-hidden />Delete</Button>
    </>}>
      <div className="grid items-start gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <ProductPhoto product={p} className="aspect-[4/3] w-full rounded-2xl" />
          <div className="mt-5 flex items-baseline justify-between"><span className="font-semibold">Cost so far</span><b className="num text-3xl font-extrabold [font-stretch:112%]">{m(cost.total)}</b></div>
          <p className="text-soft">{m(cost.price)} to buy{cost.care > 0 ? `, ${m(cost.care)} in repairs and servicing` : ""}</p>
          <dl className="rows mt-4">{facts.map(([l, v]) => <div key={l} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-2.5"><dt className="text-soft">{l}</dt><dd className="break-words">{v}</dd></div>)}</dl>
        </div>
        <div>
          <Section title="Warranty" action={addBtn("Add warranty", { kind: "warranty" })}>
            {!warranties.length && <p className="panel px-5 py-4 text-soft">None added. Add the end date and we will remind you before it runs out.</p>}
            <ul className="rows">{warranties.map((w) => {
              const s = warrantyStatus(w, db.claims);
              const claims = db.claims.filter((c) => c.warrantyId === w.id).sort((a, b) => b.date.localeCompare(a.date));
              return (
                <li key={w.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-lg">{w.end < today() ? "Ended" : "Covered until"} {pretty(w.end)}</b><Tag tone={WARRANTY_TAG[s][0]}>{WARRANTY_TAG[s][1]}</Tag>{!w.verified && <Tag>Not verified</Tag>}</div>
                  <WarrantyBar w={w} />
                  <p className="text-soft">{[w.provider, `${w.type} warranty`, w.coverage].filter(Boolean).join(", ")}{w.exclusions && `. Not covered: ${w.exclusions}`}</p>
                  {claims.map((c) => <button key={c.id} type="button" onClick={() => setOpen({ kind: "claim", warranty: w, row: c })} className="mt-2 block w-full rounded-lg bg-wash px-3 py-2 text-left hover:bg-line"><b>Claim {c.status}</b> {[pretty(c.date), c.reference, c.description].filter(Boolean).join(", ")}</button>)}
                  <div className="-ml-2 flex flex-wrap">
                    <Button look="text" onClick={() => setOpen({ kind: "claim", warranty: w })}>Add claim</Button>
                    <Button look="text" onClick={() => setOpen({ kind: "warranty", row: w })}>Edit</Button>
                    <Button look="text" disabled={busy} onClick={() => act("Warranty deleted", deleteWarrantyOps(db, w.id))}>Delete</Button>
                  </div>
                </li>
              );
            })}</ul>
          </Section>
          <Section title="Servicing" action={addBtn("Plan a service", { kind: "plan" })}>
            {!plans.length && <p className="panel px-5 py-4 text-soft">Nothing planned. Useful for AC servicing, filter changes and inspections.</p>}
            <ul className="rows">{plans.map((x) => (
              <li key={x.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><b className="text-lg">{x.title}</b><p className={x.nextDue && x.nextDue < today() ? "font-semibold text-red" : "text-soft"}>{x.nextDue ? `Due ${pretty(x.nextDue)}, ${relative(x.nextDue)}` : "Done"}{x.everyMonths > 0 && `, every ${x.everyMonths === 1 ? "month" : `${x.everyMonths} months`}`}</p></div>
                  {x.nextDue && <Button onClick={() => setOpen({ kind: "done", row: x })}>Mark as done</Button>}
                </div>
                {x.history.length > 0 && <ul className="mt-1 text-soft">{[...x.history].sort((a, b) => b.date.localeCompare(a.date)).map((h, i) => { const t = db.transactions.find((y) => y.id === h.transactionId); return <li key={i}>{pretty(h.date)}{h.note && `, ${h.note}`}{t && <>, <Link className="link" href={`/transactions/view?id=${t.id}`}>{money(t.total, t.currency)}</Link></>}</li>; })}</ul>}
                <div className="-ml-2"><Button look="text" onClick={() => setOpen({ kind: "plan", row: x })}>Edit</Button><Button look="text" disabled={busy} onClick={() => act("Service plan deleted", [{ table: "maintenance", del: x.id }])}>Delete</Button></div>
              </li>
            ))}</ul>
          </Section>
          <Section title="Repairs" action={addBtn("Add repair", { kind: "repair" })}>
            {!repairs.length && <p className="panel px-5 py-4 text-soft">No repairs recorded.</p>}
            <ul className="rows">{repairs.map((r) => {
              const t = db.transactions.find((x) => x.id === r.transactionId);
              return (
                <li key={r.id} className="py-3">
                  <div className="flex justify-between gap-4"><b className="text-lg">{r.work || r.problem || "Repair"}</b>{t && <Link className="link num" href={`/transactions/view?id=${t.id}`}>{money(t.total, t.currency)}</Link>}</div>
                  <p className="text-soft">{[pretty(r.date), r.provider, r.problem && r.work && `problem: ${r.problem}`, r.parts && `parts: ${r.parts}`].filter(Boolean).join(", ")}</p>
                  <div className="-ml-2"><Button look="text" onClick={() => setOpen({ kind: "repair", row: r })}>Edit</Button><Button look="text" disabled={busy} onClick={() => act(t ? "Repair deleted. Its bill is kept." : "Repair deleted", [{ table: "repairs", del: r.id }])}>Delete</Button></div>
                </li>
              );
            })}</ul>
          </Section>
          <Section title="Documents">
            <Files files={[]} label="Add a photo, manual or certificate" onChange={(f) => run(async () => say("Added", await commit(await attachOps(f, "product", p.id))))} />
            <div className="mt-4 space-y-4">{docs.map((d) => <details key={d.id} className="rounded-xl bg-wash px-4 py-1"><summary className="flex min-h-11 items-center font-semibold">{d.name}</summary><div className="pb-3"><DocView doc={d} />{own.has(d.id) && <Button look="text" disabled={busy} onClick={() => act("File deleted", deleteDocOps(db, d.id))}>Delete file</Button>}</div></details>)}</div>
          </Section>
        </div>
      </div>
      {open?.kind === "warranty" && <WarrantyForm p={p} w={open.row} onClose={() => setOpen(null)} />}
      {open?.kind === "claim" && <ClaimForm w={open.warranty} c={open.row} onClose={() => setOpen(null)} />}
      {open?.kind === "repair" && <RepairForm db={db} p={p} r={open.row} onClose={() => setOpen(null)} />}
      {open?.kind === "plan" && <PlanForm p={p} x={open.row} onClose={() => setOpen(null)} />}
      {open?.kind === "done" && <DoneForm db={db} p={p} x={open.row} onClose={() => setOpen(null)} />}
    </Page>
  );
}

/** How much of the cover has been used up. */
function WarrantyBar({ w }: { w: Warranty }) {
  const used = Math.min(1, Math.max(0, daysBetween(w.start, today()) / Math.max(1, daysBetween(w.start, w.end))));
  return (
    <div className="my-2.5" role="img" aria-label={`${Math.round(used * 100)}% of the warranty period has passed`}>
      <div className="h-2.5 overflow-hidden rounded-full bg-wash"><div className={`grow-x h-full rounded-full ${used >= 1 ? "bg-edge" : "bg-blue"}`} style={{ width: `${Math.max(2, used * 100)}%` }} /></div>
      <div className="mt-1 flex justify-between text-sm text-soft"><span>{pretty(w.start)}</span><span>{pretty(w.end)}</span></div>
    </div>
  );
}

/** Shared frame for the small forms: checks, saves, offers undo, closes. */
function Small({ title, onClose, make, children }: { title: string; onClose: () => void; make: () => Promise<Op[] | string> | Op[] | string; children: ReactNode }) {
  const [busy, run] = useBusy();
  const [error, setError] = useState("");
  return (
    <Dialog title={title} onClose={onClose}>
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await make(); if (typeof r === "string") return setError(r); say("Saved", await commit(r)); onClose(); }); }}>
        {children}
        {error && <p role="alert" className="font-semibold text-red sm:col-span-2">{error}</p>}
        <div className="mt-1 flex gap-2 sm:col-span-2"><Button look="main" type="submit" disabled={busy}>Save</Button><Button onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}

function WarrantyForm({ p, w, onClose }: { p: Product; w?: Warranty; onClose: () => void }) {
  const start = w?.start ?? (p.purchaseDate || today());
  const [f, setF] = useState<Warranty>(w ?? { id: newId(), productId: p.id, provider: p.brand || p.seller, type: "manufacturer", start, end: addDays(addMonths(start, 12), -1), coverage: "", exclusions: "", verified: false, remindDays: [30, 7, 0] });
  const [days, setDays] = useState(f.remindDays.join(", "));
  const [files, setFiles] = useState<File[]>([]);
  const up = (k: keyof Warranty) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Small title={w ? "Edit warranty" : "Add warranty"} onClose={onClose} make={async () => {
      if (!f.start || !f.end || f.end < f.start) return "The end date must be after the start date.";
      const remindDays = [...new Set((days.match(/\d+/g) ?? []).map(Number).filter((n) => n <= 365))].sort((a, b) => b - a);
      return [{ table: "warranties", put: { ...f, remindDays } }, ...(await attachOps(files, "warranty", f.id))];
    }}>
      <Text label="Starts" type="date" value={f.start} onChange={up("start")} />
      <Text label="Ends" type="date" value={f.end} onChange={up("end")} />
      <Pick label="Type" value={f.type} onChange={up("type")} options={[["manufacturer", "Manufacturer"], ["extended", "Extended"], ["seller", "Seller"], ["other", "Other"]]} />
      <Text label="Provider" value={f.provider} onChange={up("provider")} />
      <Text label="What is covered" value={f.coverage} onChange={up("coverage")} placeholder="Compressor only" />
      <Text label="What is not" value={f.exclusions} onChange={up("exclusions")} />
      <Text wrap="sm:col-span-2" label="Remind me, days before" value={days} onChange={setDays} hint="Separate with commas. 0 is the day it ends." />
      <div className="sm:col-span-2"><Check label="I checked these dates on the card or certificate" checked={f.verified} onChange={(verified) => setF({ ...f, verified })} /></div>
      <div className="sm:col-span-2"><Files files={files} onChange={setFiles} label="Attach the certificate" /></div>
    </Small>
  );
}

function ClaimForm({ w, c, onClose }: { w: Warranty; c?: Claim; onClose: () => void }) {
  const [f, setF] = useState<Claim>(c ?? { id: newId(), warrantyId: w.id, reference: "", date: today(), description: "", status: "pending", resolvedOn: "" });
  return (
    <Small title={c ? "Edit claim" : "Add claim"} onClose={onClose} make={() => (f.date ? [{ table: "claims", put: { ...f, resolvedOn: f.status === "pending" ? "" : f.resolvedOn || today() } }] : "Pick a date.")}>
      <Text label="Claim date" type="date" value={f.date} onChange={(date) => setF({ ...f, date })} />
      <Text label="Reference number" value={f.reference} onChange={(reference) => setF({ ...f, reference })} />
      <Pick label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v as Claim["status"] })} options={[["pending", "Pending"], ["resolved", "Resolved"], ["rejected", "Rejected"]]} />
      {f.status !== "pending" && <Text label="Closed on" type="date" value={f.resolvedOn} onChange={(resolvedOn) => setF({ ...f, resolvedOn })} />}
      <Area wrap="sm:col-span-2" label="What happened" value={f.description} onChange={(description) => setF({ ...f, description })} />
    </Small>
  );
}

/** A cost typed here becomes one normal expense, linked back, so reports count it once. */
function costOps(db: State, p: Product, cost: string, title: string, merchant: string, date: string, categoryId: string): { ops: Op[]; id: string } | null {
  if (!cost.trim()) return { ops: [], id: "" };
  const total = toPaise(cost);
  if (!(total >= 0)) return null;
  if (!total) return { ops: [], id: "" };
  const id = newId();
  return { id, ops: [{ table: "transactions", put: { ...blankTransaction(settingsOf(db).currency), id, title: `${title}, ${p.name}`, merchant, date, categoryId, total, amountPaid: total } }] };
}

function RepairForm({ db, p, r, onClose }: { db: State; p: Product; r?: Repair; onClose: () => void }) {
  const [f, setF] = useState<Repair>(r ?? { id: newId(), productId: p.id, transactionId: "", date: today(), provider: "", problem: "", work: "", parts: "" });
  const [cost, setCost] = useState("");
  const up = (k: keyof Repair) => (v: string) => setF({ ...f, [k]: v });
  const taken = new Set(db.repairs.filter((x) => x.id !== f.id).map((x) => x.transactionId));
  const bills = db.transactions.filter((t) => t.type !== "refund" && t.type !== "credit" && !taken.has(t.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100);
  return (
    <Small title={r ? "Edit repair" : "Add repair"} onClose={onClose} make={() => {
      if (!f.date) return "Pick a date.";
      if (!f.problem.trim() && !f.work.trim()) return "Say what was wrong or what was done.";
      const c = f.transactionId ? { ops: [], id: f.transactionId } : costOps(db, p, cost, f.work || "Repair", f.provider, f.date, "home-living/repairs");
      return c ? [...c.ops, { table: "repairs", put: { ...f, transactionId: c.id } }] : "The cost should be a number.";
    }}>
      <Text label="Date" type="date" value={f.date} onChange={up("date")} />
      <Text label="Done by" value={f.provider} onChange={up("provider")} />
      <Text wrap="sm:col-span-2" label="Problem" value={f.problem} onChange={up("problem")} placeholder="Not cooling" />
      <Text wrap="sm:col-span-2" label="What was done" value={f.work} onChange={up("work")} placeholder="Gas refilled" />
      <Text label="Parts replaced" value={f.parts} onChange={up("parts")} />
      {!f.transactionId && <Amount currency={settingsOf(db).currency} label="Cost" value={cost} onChange={setCost} hint="Added to your spending once." />}
      <Pick wrap="sm:col-span-2" label="Bill already recorded?" value={f.transactionId} onChange={up("transactionId")} options={[["", "No"], ...bills.map((t) => [t.id, `${pretty(t.date)}, ${t.title}, ${money(t.total, t.currency)}`] as const)]} />
    </Small>
  );
}

function PlanForm({ p, x, onClose }: { p: Product; x?: Maintenance; onClose: () => void }) {
  const [f, setF] = useState<Maintenance>(x ?? { id: newId(), productId: p.id, title: "", everyMonths: 6, nextDue: addMonths(today(), 6), remindDays: 7, history: [] });
  const opts = [[0, "Once"], [1, "Every month"], [3, "Every 3 months"], [6, "Every 6 months"], [12, "Every year"], [24, "Every 2 years"]] as const;
  return (
    <Small title={x ? "Edit service" : "Plan a service"} onClose={onClose} make={() => (!f.title.trim() ? "Give it a name." : !f.nextDue && !f.history.length ? "Pick a date." : [{ table: "maintenance", put: { ...f, title: f.title.trim() } }])}>
      <Text wrap="sm:col-span-2" label="What needs doing" value={f.title} onChange={(title) => setF({ ...f, title })} placeholder="Filter change" />
      <Text label="Next due" type="date" value={f.nextDue} onChange={(nextDue) => setF({ ...f, nextDue })} />
      <Pick label="Repeats" value={String(f.everyMonths)} onChange={(v) => setF({ ...f, everyMonths: Number(v) })} options={opts.map(([n, l]) => [String(n), l] as const)} />
      <Text label="Remind me, days before" inputMode="numeric" value={String(f.remindDays)} onChange={(v) => setF({ ...f, remindDays: Math.min(365, Number(v.replace(/\D/g, "")) || 0) })} />
    </Small>
  );
}

function DoneForm({ db, p, x, onClose }: { db: State; p: Product; x: Maintenance; onClose: () => void }) {
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [cost, setCost] = useState("");
  const next = x.everyMonths && date ? addMonths(date, x.everyMonths) : "";
  return (
    <Small title={`${x.title}: done`} onClose={onClose} make={() => {
      if (!date) return "Pick a date.";
      const c = costOps(db, p, cost, x.title, "", date, p.categoryId.startsWith("transport") ? "transport-vehicles/vehicle-servicing" : "home-living/repairs");
      return c ? [...c.ops, { table: "maintenance", put: { ...x, nextDue: next, history: [...x.history, { date, note: note.trim(), transactionId: c.id }] } }] : "The cost should be a number.";
    }}>
      <Text label="Done on" type="date" value={date} max={today()} onChange={setDate} hint={next ? `Next one: ${pretty(next)}` : undefined} />
      <Amount currency={settingsOf(db).currency} label="Cost" value={cost} onChange={setCost} hint="Added to your spending once." />
      <Text wrap="sm:col-span-2" label="Note" value={note} onChange={setNote} />
    </Small>
  );
}
