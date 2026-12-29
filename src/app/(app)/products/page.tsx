"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WARRANTY_TAG } from "@/components/lists";
import { ProductPhoto } from "@/components/product-photo";
import { Button, Empty, LinkButton, Notice, Page, say, Section, Tabs, Tag, useBusy } from "@/components/ui";
import { daysBetween, pretty, relative, today } from "@/lib/dates";
import { money } from "@/lib/money";
import { addToProductsOps, leaveOutOps, notInProducts } from "@/lib/owned";
import { warrantyStatus, type WarrantyStatus } from "@/lib/reminders";
import { commit, currencyOf, newId, useDB } from "@/lib/store";

const VIEWS = [["all", "Products"], ["warranties", "Warranties"], ["care", "Repairs and servicing"]] as const;

export default function Products() {
  const db = useDB();
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("all");
  const [busy, run] = useBusy();
  const [q, setQ] = useState("");
  const add = <LinkButton look="main" href="/products/edit"><Plus size={18} aria-hidden />Add product</LinkButton>;
  const missing = notInProducts(db);
  const offer = missing.length > 0 && (
    <div className="mb-6"><Notice>
      <p><b>{missing.length} {missing.length === 1 ? "product" : "products"} on your bills {missing.length === 1 ? "is" : "are"} not here yet:</b> {missing.slice(0, 3).map((i) => i.description).join(", ")}{missing.length > 3 && ` and ${missing.length - 3} more`}.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button look="main" disabled={busy} onClick={() => run(async () => say(`${missing.length} added to Products`, await commit(addToProductsOps(db, missing, newId))))}>Add {missing.length === 1 ? "it" : "them"}</Button>
        <Button look="text" disabled={busy} onClick={() => run(async () => say("Left out of Products", await commit(leaveOutOps(missing))))}>Leave out</Button>
      </div>
    </Notice></div>
  );
  if (!db.products.length) return <Page title="Products">{offer}<Empty title="Nothing here yet" action={add}>Products on the bills you save come here by themselves. You can also add a fridge, phone or bike by hand. Each one keeps its bill, warranty, repairs and total cost together.</Empty></Page>;

  const name = (id: string) => db.products.find((p) => p.id === id)?.name ?? "";
  const best = (id: string): WarrantyStatus | null => {
    const all = db.warranties.filter((w) => w.productId === id).map((w) => warrantyStatus(w, db.claims));
    return (["claim", "expiring", "active", "expired"] as const).find((s) => all.includes(s)) ?? null;
  };
  const shown = db.products.filter((p) => `${p.name} ${p.brand} ${p.model} ${p.serial} ${p.seller}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => Number(b.status === "owned") - Number(a.status === "owned") || b.purchaseDate.localeCompare(a.purchaseDate));
  const groups: [WarrantyStatus, string][] = [["claim", "Claim pending"], ["expiring", "Ending soon"], ["active", "Active"], ["expired", "Expired"]];
  const due = db.maintenance.filter((m) => m.nextDue).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const history = [
    ...db.repairs.map((r) => ({ id: r.id, date: r.date, productId: r.productId, what: r.work || r.problem || "Repair", who: r.provider, tx: r.transactionId })),
    ...db.maintenance.flatMap((m) => m.history.map((h, i) => ({ id: `${m.id}${i}`, date: h.date, productId: m.productId, what: m.title, who: h.note, tx: h.transactionId }))),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Page title="Products" actions={add}>
      {offer}
      <Tabs label="View" value={view} onChange={setView} options={VIEWS} />
      <div className="mt-6">
        {view === "all" && <>
          {db.products.length > 6 && <input type="search" className="control mb-5 max-w-md" aria-label="Search products" placeholder="Name, brand or serial number" value={q} onChange={(e) => setQ(e.target.value)} />}
          {!shown.length && <p className="text-soft">No product matches “{q}”.</p>}
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {shown.map((p) => {
              const s = best(p.id);
              return (
                <li key={p.id}>
                  <Link href={`/products/view?id=${p.id}`} className="group panel flex h-full flex-col p-2 transition-colors hover:border-edge">
                    <ProductPhoto product={p} className="aspect-[4/3] rounded-xl" />
                    <span className="mx-2 mt-3 flex flex-col-reverse items-start justify-between gap-1.5 sm:flex-row sm:gap-3"><b className="min-w-0 leading-snug sm:text-lg break-words group-hover:underline">{p.name}</b>{p.status !== "owned" ? <Tag>{p.status === "sold" ? "Sold" : "Disposed"}</Tag> : s && <Tag tone={WARRANTY_TAG[s][0]}>{WARRANTY_TAG[s][1]}</Tag>}</span>
                    <span className="mx-2 mt-0.5 mb-2 block text-[0.9375rem] text-soft">{[`${p.brand} ${p.model}`.trim(), p.purchaseDate && `bought ${pretty(p.purchaseDate)}`, p.price > 0 && money(p.price, currencyOf(db, p))].filter(Boolean).join(", ")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>}
        {view === "warranties" && (db.warranties.length ? groups.map(([s, title]) => {
          const ws = db.warranties.filter((w) => warrantyStatus(w, db.claims) === s).sort((a, b) => (s === "expired" ? b.end.localeCompare(a.end) : a.end.localeCompare(b.end)));
          return ws.length > 0 && (
            <Section key={s} title={title}>
              <ul className="rows">{ws.map((w) => (
                <li key={w.id}><Link href={`/products/view?id=${w.productId}`} className="flex min-h-16 items-center justify-between gap-4 rounded-lg px-2 py-2 hover:bg-wash">
                  <span className="min-w-0"><b className="block truncate">{name(w.productId)}</b><span className="text-soft">{[w.provider, w.coverage, !w.verified && "not verified"].filter(Boolean).join(", ")}</span></span>
                  <span className="shrink-0 text-right">{pretty(w.end)}<span className="block text-sm text-soft">{daysBetween(today(), w.end) < 0 ? "ended" : "ends"} {relative(w.end)}</span></span>
                </Link></li>
              ))}</ul>
            </Section>
          );
        }) : <Empty title="No warranties yet">Open a product and add its warranty. We tell you 30 days, 7 days and on the day it ends.</Empty>)}
        {view === "care" && <>
          <Section title="Next services">{due.length ? <ul className="rows">{due.map((m) => <li key={m.id}><Link href={`/products/view?id=${m.productId}`} className="flex min-h-16 items-center justify-between gap-4 rounded-lg px-2 hover:bg-wash"><span><b className="block">{m.title}</b><span className="text-soft">{name(m.productId)}</span></span><span className="text-right">{pretty(m.nextDue)}<span className={`block text-sm ${m.nextDue < today() ? "font-semibold text-red" : "text-soft"}`}>{relative(m.nextDue)}</span></span></Link></li>)}</ul> : <p className="text-soft">No servicing planned. Open a product to add AC servicing, a filter change or an inspection.</p>}</Section>
          <Section title="History">{history.length ? <ul className="rows">{history.map((h) => {
            const t = db.transactions.find((x) => x.id === h.tx);
            return <li key={h.id}><Link href={`/products/view?id=${h.productId}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg px-2 py-2 hover:bg-wash"><span className="min-w-0"><b className="block">{h.what}</b><span className="text-soft">{[pretty(h.date), name(h.productId), h.who].filter(Boolean).join(", ")}</span></span>{t && <b className="num">{money(t.total, t.currency)}</b>}</Link></li>;
          })}</ul> : <p className="text-soft">Repairs and completed services will be listed here.</p>}</Section>
        </>}
      </div>
    </Page>
  );
}
