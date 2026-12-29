"use client";
import { Pencil, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { DocView } from "@/components/doc-view";
import { KINDS, TYPES } from "@/components/record-form";
import { Button, Dialog, Empty, LinkButton, Notice, Page, say, Section, Tag, useBusy } from "@/components/ui";
import { categoryName, groupOf } from "@/lib/categories";
import { pretty, relative } from "@/lib/dates";
import { readSavedAgain } from "@/lib/intake";
import { money } from "@/lib/money";
import { isOldReading } from "@/lib/read";
import { owed } from "@/lib/reports";
import { allCategories, commit, deleteBillAndMadeOps, deleteTransactionOps, madeByBill, useDB, type Op } from "@/lib/store";

export default function ViewTransaction() {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const [asking, setAsking] = useState(false);
  const [reading, setReading] = useState("");
  const q = useSearchParams();
  const id = q.get("id");
  const t = db.transactions.find((x) => x.id === id);
  if (!t) return <Page title="Record"><Empty title="This record is not here" action={<LinkButton href="/transactions">All bills</LinkButton>}>It may have been deleted, or added on another device.</Empty></Page>;

  const cats = allCategories(db);
  const m = (n: number) => money(n, t.currency);
  const items = db.items.filter((i) => i.transactionId === t.id).sort((a, b) => a.line - b.line);
  const docs = db.docs.filter((d) => db.links.some((l) => l.docId === d.id && l.entity === "transaction" && l.entityId === t.id));
  const products = db.products.filter((p) => p.transactionId === t.id);
  const repair = db.repairs.find((r) => r.transactionId === t.id);
  const repaired = db.products.find((p) => p.id === repair?.productId);
  const rec = db.recurring.find((r) => r.id === t.recurringId);
  const original = db.transactions.find((x) => x.id === t.refundOf);
  const refunds = db.transactions.filter((x) => x.refundOf === t.id);
  const left = owed(t);
  const group = groupOf(cats, t.categoryId);
  const made = madeByBill(db, t.id);
  const alsoMade = [...made.products.map((p) => `${p.name} in Products`), ...made.recurring.map((r) => `${r.title} in Recurring`)];
  const remove = (ops: Op[]) => run(async () => { const undo = await commit(ops); router.replace("/transactions"); say(docs.length ? "Record and its original deleted" : "Record deleted", undo); });
  const read = [...docs].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).find((d) => d.extraction); // the bill this record was read from
  const again = () => run(async () => {
    try {
      router.push(`/review?doc=${await readSavedAgain(read!, t.id, (m, f) => setReading(f === undefined ? m : `${m}, ${Math.round(f * 100)}%`))}`);
    } finally {
      setReading("");
    }
  });
  const facts: [string, React.ReactNode][] = ([
    ["Type", TYPES.find(([v]) => v === t.type)![1]],
    ["Category", categoryName(cats, t.categoryId) + (group.id !== t.categoryId ? ` in ${group.name}` : "")],
    ["Paid with", t.payMethod], ["Invoice number", t.invoiceNo], ["GSTIN", t.gstin], ["Billing period", t.period],
    ["Due", left > 0 && t.dueDate && `${pretty(t.dueDate)}, ${relative(t.dueDate)}`],
    ["Recurring bill", rec && <Link className="link" href="/recurring">{rec.title}</Link>],
    ["Repair of", repaired && <Link className="link" href={`/products/view?id=${repaired.id}`}>{repaired.name}</Link>],
    ["Refund for", original && <Link className="link" href={`/transactions/view?id=${original.id}`}>{original.title}</Link>],
    ["Refunded", refunds.length > 0 && refunds.map((r) => <Link key={r.id} className="link mr-2" href={`/transactions/view?id=${r.id}`}>{m(r.total)} on {pretty(r.date)}</Link>)],
    ["Now tracking", products.length > 0 && products.map((p) => <Link key={p.id} className="link mr-2 inline-block" href={`/products/view?id=${p.id}`}>{p.name}</Link>)],
    ["Notes", t.notes && <span className="whitespace-pre-wrap">{t.notes}</span>],
  ] as [string, React.ReactNode][]).filter(([, v]) => v);

  return (
    <Page title={t.title} actions={<>
      {left > 0 && <Button look="main" disabled={busy} onClick={() => run(async () => say("Marked as paid", await commit([{ table: "transactions", put: { ...t, payStatus: "paid", amountPaid: t.total } }])))}>Mark {m(left)} as paid</Button>}
      <LinkButton href={`/transactions/edit?id=${t.id}`}><Pencil size={18} aria-hidden />Edit</LinkButton>
      <Button disabled={busy} onClick={() => (alsoMade.length ? setAsking(true) : remove(deleteTransactionOps(db, t.id)))}><Trash2 size={18} aria-hidden />Delete</Button>
    </>}>
      {asking && <Dialog title="Delete what it added too?" onClose={() => setAsking(false)}>
        <p>This bill also added:</p>
        <ul className="mt-2 list-disc pl-5">{alsoMade.map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button look="red" disabled={busy} onClick={() => remove(deleteBillAndMadeOps(db, t.id))}>Delete everything</Button>
          <Button disabled={busy} onClick={() => remove(deleteTransactionOps(db, t.id))}>Delete only the bill</Button>
        </div>
      </Dialog>}
      {read && isOldReading(read.extraction) && <div className="mb-6"><Notice>This bill was read by an older version that made more mistakes. Read it again and compare. Nothing changes until you save.</Notice></div>}
      {read && <div className="mb-6 flex flex-wrap items-center gap-3"><Button disabled={busy} onClick={again}><RefreshCw size={18} aria-hidden />Read the bill again</Button><span role="status" className="text-soft">{reading}</span></div>}
      <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className={`torn rounded-t-2xl bg-pink px-6 pt-6 text-on-pink ${q.has("new") ? "printing" : ""}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0"><p className="text-xl font-bold break-words">{t.merchant || "No merchant"}</p><p>{pretty(t.date)}</p></div>
              {left > 0 && <Tag tone="yellow">{t.payStatus === "partial" ? "Partly paid" : "Unpaid"}</Tag>}
            </div>
            {items.length > 0 && (
              <ul className="mt-5 space-y-2.5 border-t border-dashed border-current pt-4">
                {items.map((i) => <li key={i.id} className="flex justify-between gap-4"><span className="min-w-0 flex-1"><b className="font-semibold">{i.description}</b><span className="block text-sm">{i.qty !== 1 && `${i.qty}${i.unit ? ` ${i.unit}` : ""} × ${m(i.unitPrice)}, `}{KINDS.find(([k]) => k === i.kind)![1]}, {categoryName(cats, i.categoryId)}</span></span><span className="num shrink-0">{m(i.total)}</span></li>)}
              </ul>
            )}
            <dl className="mt-5 space-y-1 border-t border-dashed border-current pt-4">
              {([["Discount", -t.discount], ["Tax", t.tax], ["Other charges", t.charges], ["Round off", t.roundOff]] as const).filter(([, v]) => v).map(([l, v]) => <div key={l} className="flex justify-between"><dt>{l}</dt><dd className="num">{m(v)}</dd></div>)}
              <div className="flex items-baseline justify-between pt-1"><dt className="text-lg font-bold">Total</dt><dd className="num text-3xl font-extrabold [font-stretch:112%]">{m(t.total)}</dd></div>
              {t.payStatus === "partial" && <div className="flex justify-between"><dt>Paid so far</dt><dd className="num">{m(t.amountPaid)}</dd></div>}
            </dl>
          </div>
          <dl className="rows mt-6">{facts.map(([l, v]) => <div key={l} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5"><dt className="text-soft">{l}</dt><dd className="break-words">{v}</dd></div>)}</dl>
        </div>
        <Section className="!mt-0" title={docs.length > 1 ? "Originals" : "Original"}>
          {docs.length ? <div className="space-y-5">{docs.map((d) => <DocView key={d.id} doc={d} />)}</div> : <div className="rounded-xl bg-wash p-6"><p className="text-soft">No bill is attached.</p><LinkButton className="mt-3" href={`/transactions/edit?id=${t.id}`}>Attach one</LinkButton></div>}
        </Section>
      </div>
    </Page>
  );
}
