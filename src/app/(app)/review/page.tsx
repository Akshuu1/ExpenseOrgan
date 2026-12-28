"use client";
import { Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { DocView } from "@/components/doc-view";
import { RecordForm } from "@/components/record-form";
import { Button, Empty, LinkButton, Notice, Page, say, useBusy } from "@/components/ui";
import { blankTransaction } from "@/lib/import";
import { CURRENCIES } from "@/lib/money";
import { commit, deleteDocOps, settingsOf, useDB } from "@/lib/store";
import type { Transaction } from "@/lib/types";

export default function Review() {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const id = useSearchParams().get("doc");
  const doc = db.docs.find((d) => d.id === id);
  if (!doc || doc.status !== "review") return <Page title="Review a bill"><Empty title="Nothing to review here" action={<LinkButton href="/add" look="main">Add a bill</LinkButton>}>This bill has been saved or removed.</Empty></Page>;

  const x = doc.extraction;
  const currency = settingsOf(db).currency;
  const waiting = db.docs.filter((d) => d.status === "review").length - 1;
  const unpaid = !!x?.dueDate && !x.payMethod;
  const initial: Transaction = {
    ...blankTransaction(x?.currency && CURRENCIES.includes(x.currency) ? x.currency : currency),
    ...(x && {
      title: x.merchant || x.docType, merchant: x.merchant, date: x.date, gstin: x.gstin, invoiceNo: x.invoiceNo, dueDate: x.dueDate, period: x.period, categoryId: x.categoryId,
      subtotal: x.subtotal, discount: x.discount, tax: x.tax, roundOff: x.roundOff, total: x.total, payMethod: x.payMethod,
      type: x.items.some((i) => i.kind === "product" || i.kind === "consumable") ? "purchase" as const : "expense" as const,
      payStatus: unpaid ? "unpaid" as const : "paid" as const,
    }),
  };

  return (
    <Page
      title="Check this bill"
      actions={<Button disabled={busy} onClick={() => run(async () => { const undo = await commit(deleteDocOps(db, doc.id)); say("Bill discarded", undo); router.replace("/home"); })}><Trash2 size={18} aria-hidden />Discard</Button>}
    >
      {waiting > 0 && <p className="-mt-3 mb-5 text-soft">{waiting} more waiting after this one.</p>}
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="lg:sticky lg:top-6">
          <DocView doc={doc} tall />
          {x && <details className="mt-2"><summary className="flex min-h-11 items-center font-semibold text-blue">Text we read</summary><pre className="max-h-72 overflow-auto rounded-xl bg-wash p-4 text-sm whitespace-pre-wrap">{x.text || "Nothing readable."}</pre></details>}
        </div>
        <div>
          {!x && <div className="mb-6"><Notice>We could not read this one, but the original is safe. Fill in what you need.</Notice></div>}
          <RecordForm key={doc.id} initial={initial} extraction={x} docId={doc.id} isNew />
        </div>
      </div>
    </Page>
  );
}
