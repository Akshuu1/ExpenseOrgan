"use client";
import { Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DocView } from "@/components/doc-view";
import { RecordForm } from "@/components/record-form";
import { Button, Empty, LinkButton, Notice, Page, Pick, say, useBusy } from "@/components/ui";
import { blankTransaction } from "@/lib/import";
import { findOriginal } from "@/lib/duplicates";
import { isOldReading } from "@/lib/read";
import { CURRENCIES } from "@/lib/money";
import { readAgain } from "@/lib/intake";
import { recordedPayments } from "@/lib/payments";
import { commit, deleteDocOps, settingsOf, useDB } from "@/lib/store";
import type { Transaction } from "@/lib/types";
import { LANGUAGES } from "@/lib/words";

const CHOICES = Object.entries(LANGUAGES).map(([id, l]) => [id, l.name] as const).sort((a, b) => a[1].localeCompare(b[1]));

export default function Review() {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  const [reading, setReading] = useState("");
  const [times, setTimes] = useState(0); // a new reading needs a fresh form
  const id = useSearchParams().get("doc");
  const doc = db.docs.find((d) => d.id === id);
  // A bill that was waiting since before the reader improved is read again, not shown with its old mistakes.
  const stale = doc?.status === "review" && isOldReading(doc.extraction);
  const renewed = useRef("");
  useEffect(() => {
    if (!stale || !doc || renewed.current === doc.id) return;
    renewed.current = doc.id;
    void run(async () => {
      try {
        await readAgain(doc, "", (m, f) => setReading(f === undefined ? m : `${m}, ${Math.round(f * 100)}%`));
        setTimes((n) => n + 1);
        say("Read again with the improved reader");
      } finally {
        setReading("");
      }
    });
  });
  if (!doc || doc.status !== "review") return <Page title="Review a bill"><Empty title="Nothing to review here" action={<LinkButton href="/add" look="main">Add a bill</LinkButton>}>This bill has been saved or removed.</Empty></Page>;

  const x = doc.extraction;
  const currency = settingsOf(db).currency;
  const waiting = db.docs.filter((d) => d.status === "review").length - 1;
  const unpaid = !!x?.dueDate && !x.payMethod;
  const old = db.transactions.find((t) => t.id === doc.replaces);
  const kept = old && recordedPayments(old); // reading a bill again never forgets what was paid
  const initial: Transaction = {
    ...blankTransaction(x?.currency && CURRENCIES.includes(x.currency) ? x.currency : currency),
    ...(x && {
      title: x.refund ? `Refund from ${x.merchant || "a shop"}` : x.merchant || x.docType,
      refundOf: x.refund ? findOriginal(db, x.refundFor ?? "", x.merchant) || (old?.refundOf ?? "") : "", merchant: x.merchant, date: x.date, gstin: x.gstin, invoiceNo: x.invoiceNo, dueDate: x.dueDate, period: x.period, categoryId: x.categoryId,
      subtotal: x.subtotal, discount: x.discount, tax: x.tax, roundOff: x.roundOff, total: x.total, payMethod: x.payMethod,
      type: x.refund ? "refund" as const : x.items.some((i) => i.kind === "product" || i.kind === "consumable") ? "purchase" as const : "expense" as const,
      ...(!x.refund && { payments: kept ?? x.payments ?? (x.paid ? [{ amount: x.paid, method: x.payMethod, date: x.date }] : undefined) }),
      payStatus: x.paid ? "partial" as const : unpaid ? "unpaid" as const : "paid" as const, amountPaid: x.paid ?? 0,
    }),
  };

  const again = (language: string) => run(async () => {
    setReading("Opening the bill");
    try {
      const undo = await readAgain(doc, language, (m, f) => setReading(f === undefined ? m : `${m}, ${Math.round(f * 100)}%`));
      setTimes((n) => n + 1);
      say(`Read again in ${LANGUAGES[language].name}`, async () => { await undo(); setTimes((n) => n + 1); });
    } finally {
      setReading("");
    }
  });

  return (
    <Page
      title="Check this bill"
      actions={<Button disabled={busy} onClick={() => run(async () => { const undo = await commit(deleteDocOps(db, doc.id)); say("Bill discarded", undo); router.replace("/home"); })}><Trash2 size={18} aria-hidden />Discard</Button>}
    >
      {waiting > 0 && <p className="-mt-3 mb-5 text-soft">{waiting} more waiting after this one.</p>}
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="lg:sticky lg:top-6">
          <DocView doc={doc} tall />
          <div className="mt-4">
            <Pick label="Bill language" value={x?.language ?? "en"} onChange={(v) => void again(v)} options={CHOICES} hint={<span role="status">{reading || "Wrong language? Pick the right one and we read it again."}</span>} />
          </div>
          {x && <details className="mt-2"><summary className="flex min-h-11 items-center font-semibold text-blue">Text we read</summary><pre className="max-h-72 overflow-auto rounded-xl bg-wash p-4 text-sm whitespace-pre-wrap">{x.text || "Nothing readable."}</pre></details>}
        </div>
        <div>
          {doc.replaces && <div className="mb-6"><Notice>This is a new reading of a bill you already saved. Saving it replaces the old record. Discard it to keep the old one.</Notice></div>}
          {stale && <div className="mb-6"><Notice>{reading || "Reading this bill again with the improved reader."}</Notice></div>}
          {!x && <div className="mb-6"><Notice>We could not read this one, but the original is safe. Fill in what you need.</Notice></div>}
          {!(stale && reading) && <RecordForm key={`${doc.id}-${times}`} initial={initial} extraction={x} docId={doc.id} isNew />}
        </div>
      </div>
    </Page>
  );
}
