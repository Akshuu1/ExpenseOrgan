"use client";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { TYPES } from "@/components/record-form";
import { ExportButtons } from "@/components/export-buttons";
import { BillRow } from "@/components/lists";
import { Amount, Button, CategoryPick, Empty, LinkButton, Page, Pick, Text } from "@/components/ui";
import { groupOf } from "@/lib/categories";
import { money, toPaise } from "@/lib/money";
import { METHODS, paymentsOf } from "@/lib/payments";
import { inRange, spent } from "@/lib/reports";
import { chipFor, parseQuery, runQuery } from "@/lib/search";
import { allCategories, settingsOf, useDB } from "@/lib/store";

const NONE = { type: "", category: "", method: "", status: "", from: "", to: "", min: "", max: "", merchant: "" };
const PAGE = 100;

export default function Transactions() {
  const db = useDB();
  const { currency } = settingsOf(db);
  const [text, setText] = useState("");
  const [f, setF] = useState(NONE);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const q = useMemo(() => parseQuery(text), [text]);

  const rows = useMemo(() => {
    const cats = allCategories(db);
    const min = toPaise(f.min || "0"), max = f.max ? toPaise(f.max) : Infinity;
    const inCat = (id: string) => id === f.category || groupOf(cats, id).id === f.category;
    const pre = db.transactions.filter((t) =>
      (!f.type || (f.type === "recurring" ? !!t.recurringId : t.type === f.type)) &&
      (!f.category || inCat(t.categoryId) || db.items.some((i) => i.transactionId === t.id && inCat(i.categoryId))) &&
      (!f.method || paymentsOf(t).some((p) => p.method === f.method) || t.payMethod === f.method) && (!f.status || t.payStatus === f.status) && (!f.from || t.date >= f.from) && (!f.to || t.date <= f.to) &&
      (!f.merchant || t.merchant === f.merchant) && !(t.total < min) && !(t.total > max));
    return runQuery(db, q, pre);
  }, [db, f, q]);

  const active = Object.values(f).filter(Boolean).length;
  const total = spent(inRange(rows, { from: "0", to: "9999" }, currency).rows);
  const clear = () => { setF(NONE); setText(""); };
  const set = (k: keyof typeof NONE) => (v: string) => { setF({ ...f, [k]: v }); setLimit(PAGE); };

  if (!db.transactions.length) return <Page title="Bills"><Empty title="No records yet" action={<><LinkButton look="main" href="/add">Add a record</LinkButton><LinkButton href="/import">Import a spreadsheet</LinkButton></>}>Upload a bill, or type in an expense. Everything you save can be searched from here, down to the single item.</Empty></Page>;

  const methods = [...new Set([...METHODS, ...db.transactions.flatMap((t) => (t.payments ? t.payments.map((p) => p.method) : [t.payMethod]))].filter(Boolean))];
  const merchants = [...new Set(db.transactions.map((t) => t.merchant).filter(Boolean))].sort();
  return (
    <Page title="Bills" actions={<LinkButton href="/recurring">Recurring bills</LinkButton>}>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-soft" aria-hidden />
          <input type="search" className="control !pl-11" aria-label="Search bills" placeholder="Try “groceries last month” or “above 5000”" value={text} onChange={(e) => { setText(e.target.value); setLimit(PAGE); }} />
        </div>
        <Button aria-expanded={open} aria-label={`Filters${active ? `, ${active} on` : ""}`} onClick={() => setOpen(!open)}><SlidersHorizontal size={20} aria-hidden /><span className="hidden sm:inline">Filters</span>{active > 0 && <span className="num grid size-6 place-items-center rounded-full bg-blue text-sm text-on-blue">{active}</span>}</Button>
      </div>

      {open && (
        <div className="mt-3 grid grid-cols-2 gap-4 rounded-xl bg-wash p-4 md:grid-cols-4">
          <Pick label="Type" value={f.type} onChange={set("type")} options={[["", "All"], ...TYPES, ["recurring", "Recurring bills"]]} />
          <CategoryPick any="All" value={f.category} onChange={set("category")} />
          <Pick label="Merchant" value={f.merchant} onChange={set("merchant")} options={[["", "All"], ...merchants.map((m) => [m, m] as const)]} />
          <Pick label="Payment method" value={f.method} onChange={set("method")} options={[["", "All"], ...methods.map((m) => [m, m] as const)]} />
          <Text label="From" type="date" value={f.from} onChange={set("from")} />
          <Text label="To" type="date" value={f.to} onChange={set("to")} />
          <Amount currency={settingsOf(db).currency} label="At least" value={f.min} onChange={set("min")} />
          <Amount currency={settingsOf(db).currency} label="At most" value={f.max} onChange={set("max")} placeholder="Any" />
          <Pick label="Payment status" value={f.status} onChange={set("status")} options={[["", "All"], ["paid", "Paid"], ["unpaid", "Not paid"], ["partial", "Partly paid"]]} />
        </div>
      )}

      <div className="mt-4 mb-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
        <p aria-live="polite" className="mr-auto"><b className="num">{rows.length}</b> {rows.length === 1 ? "record" : "records"}, <b className="num">{money(total, currency)}</b></p>
        {[...q.chips, ...(f.from || f.to ? [chipFor(f.from, f.to)] : [])].map((c) => <span key={c} className="rounded-full bg-pink px-3 py-0.5 font-semibold text-on-pink">{c}</span>)}
        {(active > 0 || text) && <Button look="text" onClick={clear}><X size={18} aria-hidden />Clear</Button>}
      </div>

      {rows.length ? (
        <>
          <div className="rows -mx-2">{rows.slice(0, limit).map((t) => <BillRow key={t.id} t={t} />)}</div>
          {rows.length > limit && <Button className="mt-4" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, rows.length - limit)} more</Button>}
          <div className="mt-8"><ExportButtons rows={rows} range={{ from: f.from || "0000-01-01", to: f.to || "9999-12-31" }} title="Records" /></div>
        </>
      ) : <Empty title="Nothing matches" action={<Button onClick={clear}>Clear search and filters</Button>}>Try fewer words, or a wider date range.</Empty>}
    </Page>
  );
}
