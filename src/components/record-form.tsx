"use client";
import { Paperclip, Plus, Split, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { nearest } from "@/lib/classifier";
import { taughtBill, taughtItem } from "@/lib/learned";
import { filedByHand } from "@/lib/training";
import { classifyItem, isKept, isMonthly, UNSORTED } from "@/lib/categories";
import { addDays, addMonths, daysBetween, lastTimes, nextOccurrence, pretty, today } from "@/lib/dates";
import { findDuplicates, findOriginal, findRepaired, isMoneyIn as comesBack, waitingRefunds } from "@/lib/duplicates";
import { ACCEPT, attachOps } from "@/lib/intake";
import { CURRENCY_CHOICES, money, symbolOf, toInput, toPaise } from "@/lib/money";
import { productFrom } from "@/lib/owned";
import { METHODS, paymentsOf, recordedPayments, sumOf, withPayments } from "@/lib/payments";
import { suggestSpelling, topicOf } from "@/lib/spelling";
import { commit, deleteBillAndMadeOps, deleteTransactionOps, newId, settingsOf, useDB, type Op } from "@/lib/store";
import type { Certainty, Doc, Extraction, Item, ItemKind, Transaction, TxType } from "@/lib/types";
import { PaymentRows, paymentsError, payRow, toPayments, type PayRow } from "./payments";
import { Amount, Area, Button, CategoryPick, Check, cx, Field, Notice, Pick, say, Text, useBusy } from "./ui";

export const TYPES: [TxType, string][] = [["purchase", "Purchase"], ["expense", "Expense"], ["refund", "Refund"], ["credit", "Credit or adjustment"]];
export const KINDS: [ItemKind, string][] = [["product", "Product"], ["consumable", "Consumable"], ["food", "Food"], ["service", "Service"], ["fee", "Fee"], ["utility", "Utility charge"], ["other", "Other"]];

type Track = "no" | "one" | "each";
type Row = { id: string; description: string; kind: ItemKind; categoryId: string; qty: string; unit: string; unitPrice: string; discount: number; tax: number; total: string; track: Track; serial: string; warranty: string; check: boolean; tracked: boolean; chosenAt?: number; remembered?: boolean; similar?: boolean };

/** Every product goes to Products unless unticked. Several of one thing that lasts, like two fans, become separate records; three shirts stay one. */
const trackFor = (kind: ItemKind, categoryId: string, qty: number, warranty = 0): Track =>
  kind !== "product" ? "no" : (isKept(categoryId) || warranty) && Number.isInteger(qty) && qty > 1 && qty <= 10 ? "each" : "one";

const rowFrom = (i: Partial<Row>): Row => ({ id: newId(), description: "", kind: "other", categoryId: "", qty: "1", unit: "", unitPrice: "", discount: 0, tax: 0, total: "", track: "no", serial: "", warranty: "", check: false, tracked: false, ...i });

/** Amount text to paise; blank counts as zero, nonsense as NaN. */
const paise = (t: string) => (t.trim() ? toPaise(t) : 0);
const serialCount = (x: string) => x.split(",").filter((c) => c.trim()).length;
const zero = (n: number) => (Number.isNaN(n) ? 0 : n);

/** A misread name, put right with one tap. Never changed without asking. */
function DidYouMean({ ask = "Did you mean", names = [], onPick }: { ask?: string; names?: string[]; onPick: (name: string) => void }) {
  if (!names.length) return null;
  return (
    <div role="group" aria-label={ask} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
      <span className="text-soft">{ask}</span>
      {names.map((n) => <button key={n} type="button" onClick={() => onPick(n)} className="min-h-11 rounded-full border border-line px-4 text-base font-semibold text-blue hover:border-blue">{n}</button>)}
    </div>
  );
}

export type RecordFormProps = {
  initial: Transaction;
  items?: Item[];
  extraction?: Extraction | null;
  docId?: string; // the bill being reviewed
  isNew: boolean;
};

export function RecordForm({ initial, items = [], extraction, docId, isNew }: RecordFormProps) {
  const db = useDB();
  const router = useRouter();
  const [busy, run] = useBusy();
  // For Hindi names read from a photo: what a misread one probably was. Only for names still as they were read.
  const spelling = useMemo(() => {
    const names = extraction?.engine === "ocr" ? [extraction.merchant, ...extraction.items.map((i) => i.description)] : [];
    const topic = names.length ? topicOf(extraction!.text) : "";
    return new Map(names.map((n) => [n, suggestSpelling(n, topic, extraction!.maybe)]));
  }, [extraction]);
  const [id] = useState(() => initial.id || newId());
  // What the user picked by hand on earlier bills beats our own guess. It keeps the time it was picked, so a newer pick wins.
  const [taught] = useState(() => (extraction ? taughtBill(db, initial.merchant) : undefined));
  const [remembered, setRemembered] = useState(!!taught);
  const [t, setT] = useState(() => ({ ...initial, ...(initial.payments && { payMethod: "" }), ...(taught && { categoryId: taught.categoryId, chosenAt: taught.chosenAt }) }));
  const recall = (name: string, qty: number, warranty = 0): Partial<Row> | null => {
    const was = taughtItem(db, name);
    return was ? { categoryId: was.categoryId, kind: was.kind, chosenAt: was.chosenAt, remembered: true, track: was.notOwned ? "no" : trackFor(was.kind, was.categoryId, qty, warranty) } : null;
  };
  /** Not filed before, but much like something that was. Only a guess, so it is not counted as the user's own pick. */
  const similar = (name: string, qty: number, billCategory: string): Partial<Row> | null => {
    const lessons = filedByHand(db);
    if (!lessons.length || !nearest(name, lessons)?.taught) return null;
    const g = classifyItem(name, billCategory, lessons);
    return lessons.some((l) => l.categoryId === g.categoryId) && g.categoryId !== classifyItem(name, billCategory).categoryId ? { categoryId: g.categoryId, kind: g.kind, similar: true, track: trackFor(g.kind, g.categoryId, qty) } : null;
  };
  // Several payments, or null for the simple case: one method, paid or not.
  const [pays, setPays] = useState<PayRow[] | null>(() => (initial.payments?.length || initial.payStatus === "partial" ? paymentsOf(initial).map(payRow) : null));
  const [amt, setAmt] = useState(() => ({ total: toInput(initial.total), discount: toInput(initial.discount), tax: toInput(initial.tax), charges: toInput(initial.charges), roundOff: toInput(initial.roundOff) }));
  const [rows, setRows] = useState<Row[]>(() => items.map((i) => rowFrom({
    id: i.id, description: i.description, kind: i.kind, categoryId: i.categoryId, qty: String(i.qty), unit: i.unit, unitPrice: toInput(i.unitPrice), discount: i.discount, tax: i.tax, total: toInput(i.total), chosenAt: i.chosenAt,
    tracked: db.products.some((p) => p.itemId === i.id),
  })).concat((extraction?.items ?? []).map((i) => rowFrom({
    description: i.description, kind: i.kind, categoryId: i.categoryId, qty: String(i.qty), unit: i.unit, unitPrice: toInput(i.unitPrice), tax: i.tax ?? 0, total: toInput(i.total), serial: i.serial, warranty: i.warrantyMonths ? String(i.warrantyMonths) : "", check: i.check, // Parts on a repair bill belong to the thing repaired.
    track: /repair|servic/.test(extraction!.categoryId) && !isKept(i.categoryId) ? "no" : trackFor(i.kind, i.categoryId, i.qty, i.warrantyMonths),
    ...(taught && i.categoryId === UNSORTED && { categoryId: "" }), // we did not know it, so it goes with the bill
    ...(recall(i.description, i.qty, i.warrantyMonths) ?? similar(i.description, i.qty, extraction!.categoryId === UNSORTED ? "" : extraction!.categoryId)),
  }))));
  const [files, setFiles] = useState<File[]>([]);
  const { hash, replaces } = db.docs.find((d) => d.id === docId) ?? {};
  const oldRepair = db.repairs.find((r) => r.transactionId && (r.transactionId === id || r.transactionId === replaces));
  const [repairOf, setRepairOf] = useState(oldRepair?.productId ?? "");
  const [notRepair, setNotRepair] = useState(false);
  const [addCover, setAddCover] = useState(true);
  const [asCorrection, setAsCorrection] = useState(true);
  const [opened] = useState(() => JSON.stringify(initial));
  const [warnedStale, setWarnedStale] = useState(false);
  const [refundIsRight, setRefundIsRight] = useState(false);
  const [more, setMore] = useState(!isNew || !!docId);
  const [repeat, setRepeat] = useState<boolean | null>(null); // null: not touched, so use the suggestion
  const [notLinked, setNotLinked] = useState(false);
  const [tried, setTried] = useState(false);

  const up = (p: Partial<Transaction>) => setT((x) => ({ ...x, ...p }));
  const money_ = (n: number) => money(n, t.currency);

  /** File a new or corrected name, but never over a category that is already there. */
  const filed = (r: Row, name: string): Partial<Row> => {
    if (!name.trim() || r.chosenAt) return {};
    const known = recall(name, Number(r.qty));
    if (known && (!r.categoryId || r.categoryId === UNSORTED || r.categoryId === t.categoryId)) return known;
    if ((r.categoryId && r.categoryId !== UNSORTED)) return {};
    const billCategory = t.categoryId === UNSORTED ? "" : t.categoryId;
    const like = similar(name, Number(r.qty), billCategory);
    if (like) return like;
    const g = classifyItem(name, billCategory);
    return { categoryId: g.categoryId, kind: g.kind, track: trackFor(g.kind, g.categoryId, Number(r.qty)) };
  };
  /** A shop's name typed or corrected here may be one the user has filed before. */
  const fromShop = (merchant: string) => {
    const known = isNew && !t.chosenAt && !t.recurringId ? taughtBill(db, merchant) : undefined;
    if (!known) return;
    up({ categoryId: known.categoryId, chosenAt: known.chosenAt });
    setRemembered(true);
  };
  const setRow = (rid: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => {
    if (r.id !== rid) return r;
    const n = { ...r, ...p };
    if ("qty" in p || "unitPrice" in p) {
      const net = Math.round(Number(n.qty) * paise(n.unitPrice));
      const was = paise(r.total) - r.tax; // tax printed inside the row grows and shrinks with it
      if (r.tax && was > 0 && !Number.isNaN(net)) n.tax = Math.round((net * r.tax) / was);
      const sum = net + n.tax;
      if (!Number.isNaN(sum) && n.unitPrice) n.total = toInput(sum);
      n.check = false;
    }
    if ("total" in p) [n.check, n.tax] = [false, 0];
    return n;
  }));

  const rowSum = rows.reduce((a, r) => a + zero(paise(r.total)), 0);
  const total = paise(amt.total);
  const [disc, tax, charges, round] = [amt.discount, amt.tax, amt.charges, amt.roundOff].map((x) => zero(paise(x)));
  // Tax may be on top of the row prices or already inside them (MRP); both are normal in India.
  const onTop = rowSum - disc + tax + charges + round;
  const inside = rowSum - disc + charges + round;
  const agrees = !rows.length || [onTop, inside, rowSum + round].some((x) => Math.abs(x - total) <= 100);
  const suggested = onTop;
  const effective = amt.total.trim() ? total : rows.length ? suggested : 0;

  const errors = {
    title: t.title.trim() ? "" : "Give it a name, like “Groceries”.",
    total: Number.isNaN(effective) || effective <= 0 ? "Enter an amount above zero." : "",
    date: !t.date ? "Pick a date." : t.date < "1950" || t.date > "2100" ? "Check the year." : "",
    payments: pays && !comesBack(t.type) ? paymentsError(pays, zero(effective), t.currency) : "",
    extras: [amt.discount, amt.tax, amt.charges, amt.roundOff].some((x) => Number.isNaN(paise(x))) ? "Use numbers only." : "",
    rows: rows.some((r) => !r.description.trim() || Number.isNaN(paise(r.total)) || !(Number(r.qty) > 0)) ? "Each item needs a name, a quantity and an amount." : "",
  };
  const isMoneyIn = comesBack(t.type);
  // A corrected invoice takes the place of the first one, or the purchase would be counted twice.
  const corrected = isNew && !replaces && extraction?.corrects ? db.transactions.find((x) => x.id === findOriginal(db, extraction.corrects!, t.merchant)) : undefined;
  const oldId = replaces ?? (asCorrection ? corrected?.id : undefined);
  const oldProducts = oldId ? db.products.filter((p) => p.transactionId === oldId) : [];
  // Products with a history of their own are kept as they are, never made again from the bill.
  const keepProducts = oldProducts.length > 0 && (!replaces || oldProducts.some((p) => db.repairs.some((x) => x.productId === p.id) || db.maintenance.some((x) => x.productId === p.id) || db.links.some((x) => x.entity === "product" && x.entityId === p.id)
    || db.warranties.filter((x) => x.productId === p.id).some((w, n) => n > 0 || w.verified || db.claims.some((c) => c.warrantyId === w.id) || db.links.some((x) => x.entityId === w.id))));
  const original = isMoneyIn ? db.transactions.find((x) => x.id === t.refundOf && x.currency === t.currency) : undefined;
  const alreadyBack = original ? db.transactions.filter((x) => x.refundOf === original.id && x.id !== id && x.id !== replaces).reduce((a, x) => a + x.total, 0) : 0;
  const tooMuchBack = !!original && alreadyBack + zero(effective) > original.total;
  const bad = (tooMuchBack && !refundIsRight) || Object.values(errors).some(Boolean);
  const show = (e: string) => (tried ? e : "");

  const dupes = findDuplicates(db, { id, merchant: t.merchant, date: t.date, total: effective, invoiceNo: t.invoiceNo, type: t.type }, hash, docId).filter((d) => d.transaction.id !== replaces && d.transaction.id !== corrected?.id);
  const same = (a: string, b: string) => !!a && !!b && a.toLowerCase().includes(b.toLowerCase().split(" ")[0]);
  const template = db.recurring.find((r) => r.active && !t.recurringId && isNew && (same(t.merchant, r.merchant) || same(r.merchant, t.merchant)));
  const linked = t.recurringId || (template && !notLinked && template.categoryId === t.categoryId ? template.id : "");
  const own = settingsOf(db).currency;
  const canRepeat = isNew && t.type !== "refund" && t.type !== "credit" && !template && !t.recurringId && t.currency === own && isMonthly(t.categoryId);
  const repeats = canRepeat && !!t.date && (repeat ?? t.date >= addDays(today(), -45)); // an old bill says nothing about next month
  const merchants = [...new Set(db.transactions.map((x) => x.merchant).filter(Boolean))];
  const attached = isNew ? [] : db.links.filter((l) => l.entity === "transaction" && l.entityId === id).flatMap((l) => db.docs.filter((d) => d.id === l.docId).map((d) => ({ link: l, doc: d })));

  // A repair bill that names something in Products is offered as that thing's repair.
  const isRepair = !!extraction && !isMoneyIn && (/repair|servic/.test(t.categoryId) || !!extraction.problem || extraction.items.some((i) => i.kind === "service" && /repair|replac|servic/i.test(i.description)));
  const maybe = isRepair && extraction ? findRepaired(db, extraction.text) : "";
  const suggestion = !repairOf && !notRepair ? db.products.find((p) => p.id === maybe) : undefined;
  const repaired = isMoneyIn ? undefined : db.products.find((p) => p.id === repairOf);
  const covers = repaired ? db.warranties.filter((w) => w.productId === repaired.id).sort((a, b) => b.end.localeCompare(a.end)) : [];
  const active = covers.find((w) => w.start <= t.date && w.end >= t.date);
  const cover = isNew && !replaces ? extraction?.repairWarranty : undefined;

  const save = () => run(async () => {
    setTried(true);
    if (bad) {
      setMore(true);
      return say("A few things need fixing first.");
    }
    const now = db.transactions.find((x) => x.id === id);
    if (!isNew && now && JSON.stringify(now) !== opened && !warnedStale) {
      setWarnedStale(true);
      return say("This record was changed in another tab after you opened it. Save again to replace that change, or cancel to keep it.");
    }
    const single = { payments: undefined, amountPaid: isMoneyIn || t.payStatus === "paid" ? effective : 0 };
    let tx: Transaction = {
      ...t, ...single, recurringId: isMoneyIn ? "" : linked, id, title: t.title.trim(), merchant: t.merchant.trim(), categoryId: t.categoryId || "other/miscellaneous", total: effective, payStatus: isMoneyIn ? "paid" : t.payStatus,
      discount: disc, tax, charges, roundOff: round, subtotal: rows.length ? rowSum : t.subtotal, refundOf: isMoneyIn ? t.refundOf : "",
    };
    if (pays && !isMoneyIn) tx = withPayments(tx, toPayments(pays));
    // A corrected invoice does not undo what was already paid on the first one.
    else if (corrected && asCorrection && !isMoneyIn && recordedPayments(corrected)) tx = withPayments(tx, recordedPayments(corrected)!);
    const ops: Op[] = [{ table: "transactions", put: tx }];
    // A new reading or a corrected invoice takes the place of the old record. Everything tied to that one moves over.
    const old = db.transactions.find((x) => x.id === oldId);
    if (old && oldId) {
      const gone = keepProducts ? deleteTransactionOps(db, oldId) : deleteBillAndMadeOps(db, oldId);
      ops.unshift(...gone.filter((o) => !(o.table === "recurring" && "del" in o && o.del === linked) && !(corrected && ["docs", "files", "links"].includes(o.table))));
      if (corrected) db.links.filter((l) => l.entity === "transaction" && l.entityId === oldId).forEach((l) => ops.push({ table: "links", put: { ...l, entityId: id } })); // both files stay readable
      if (keepProducts) oldProducts.forEach((p) => ops.push({ table: "products", put: { ...p, transactionId: id, itemId: "" } }));
      tx.recurringId ||= old.recurringId;
    }
    if (!isMoneyIn && !replaces) waitingRefunds(db, tx).filter((x) => x.id !== id).forEach((x) => ops.push({ table: "transactions", put: { ...x, refundOf: id } }));
    if (oldId) db.transactions.filter((x) => x.refundOf === oldId && x.id !== oldId).forEach((x) => ops.push({ table: "transactions", put: { ...x, refundOf: id } }));
    items.filter((i) => !rows.some((r) => r.id === i.id)).forEach((i) => {
      ops.push({ table: "items", del: i.id });
      db.products.filter((p) => p.itemId === i.id).forEach((p) => ops.push({ table: "products", put: { ...p, itemId: "" } }));
    });
    rows.forEach((r, n) => {
      const qty = Number(r.qty);
      const item: Item = { id: r.id, transactionId: id, line: n + 1, description: r.description.trim(), kind: r.kind, categoryId: r.categoryId || tx.categoryId, qty, unit: r.unit, unitPrice: r.unitPrice ? paise(r.unitPrice) : Math.round(paise(r.total) / qty), discount: r.discount, tax: r.tax, total: paise(r.total), ...(r.categoryId && r.chosenAt && { chosenAt: r.chosenAt }) };
      const before = items.find((i) => i.id === r.id);
      const leftOut = keepProducts || (r.track === "no" && (before ? !!before.notOwned : r.kind === "product" && !r.tracked));
      ops.push({ table: "items", put: leftOut ? { ...item, notOwned: true } : item });
      if (r.track === "no" || r.tracked || isMoneyIn || keepProducts) return; // something sent back is not something new to own
      const count = r.track === "each" ? Math.round(qty) : 1;
      const serials = r.serial.split(",").map((x) => x.trim());
      for (let k = 0; k < count; k++) {
        const pid = newId();
        ops.push({ table: "products", put: productFrom(item, tx, pid, {
          serial: r.track === "each" ? serials[k] ?? "" : r.serial.trim(),
          ...(count > 1 && { name: `${item.description} (${k + 1})`, price: Math.round(item.total / qty) }),
        }) });
        const months = Number(r.warranty);
        if (months > 0) ops.push({ table: "warranties", put: { id: newId(), productId: pid, provider: tx.merchant, type: "manufacturer", start: tx.date, end: addDays(addMonths(tx.date, months), -1), coverage: "", exclusions: "", verified: false, remindDays: [30, 7, 0] } });
      }
    });
    // The bill's date is also the day its products were bought and their warranties began.
    let moved = 0;
    if (!isNew && now && now.date !== tx.date) for (const p of db.products.filter((x) => x.transactionId === id && x.purchaseDate === now.date)) {
      ops.push({ table: "products", put: { ...p, purchaseDate: tx.date } });
      for (const w of db.warranties.filter((x) => x.productId === p.id && x.start === now.date)) {
        ops.push({ table: "warranties", put: { ...w, start: tx.date, end: addDays(w.end, daysBetween(now.date, tx.date)) } });
        moved++;
      }
    }
    if (docId) {
      const doc = db.docs.find((d) => d.id === docId);
      if (doc) ops.push({ table: "docs", put: { ...doc, status: "saved", replaces: undefined } });
      if (!db.links.some((l) => l.docId === docId && l.entityId === id)) ops.push({ table: "links", put: { id: newId(), docId, entity: "transaction", entityId: id } });
    }
    ops.push(...(await attachOps(files, "transaction", id)));

    if (repaired) {
      const work = rows.filter((r) => r.kind !== "fee" && !/\bcharges?\b/i.test(r.description)).map((r) => r.description.trim()).join(", ");
      if (cover && addCover && tx.date) ops.push({ table: "warranties", put: { id: newId(), productId: repaired.id, provider: tx.merchant, type: "seller", start: tx.date, end: addDays(addMonths(tx.date, cover.months), -1), coverage: cover.covers, exclusions: "", verified: false, remindDays: [30, 7, 0] } });
      ops.push({ table: "repairs", put: { id: oldRepair?.id ?? newId(), problem: extraction?.problem ?? "", work: work || tx.title, parts: "", ...oldRepair, productId: repaired.id, transactionId: id, date: tx.date, provider: tx.merchant } });
    } else if (oldRepair) ops.push({ table: "repairs", del: oldRepair.id });

    // Recording this month's bill moves the reminder on; the date alone never does.
    const rec = db.recurring.find((r) => r.id === tx.recurringId);
    if (isNew && !replaces && rec && tx.date >= addDays(rec.nextDue, -20)) ops.push({ table: "recurring", put: { ...rec, nextDue: nextOccurrence(rec.start, rec.frequency, rec.customDays, rec.nextDue) } });

    if (repeats) {
      const rid = newId();
      const start = tx.dueDate || tx.date;
      const latest = start > today() ? start : today();
      tx.recurringId = rid;
      ops.push({ table: "recurring", put: { id: rid, title: tx.title, merchant: tx.merchant, categoryId: tx.categoryId, amount: tx.total, frequency: "monthly", customDays: 30, start, nextDue: nextOccurrence(start, "monthly", 30, latest), remindDays: 3, active: true } });
    }

    const undo = await commit(ops, docId
      ? { table: "docs", id: docId, ok: (d) => (d as Doc | undefined)?.status === "review", message: "This bill was already saved or removed in another tab, so it was not saved again." }
      : now ? { table: "transactions", id, ok: (x) => JSON.stringify(x) === JSON.stringify(now), message: "This record was changed in another tab just now. Nothing was saved, so check it and save again." } : undefined);
    const added = isMoneyIn || keepProducts ? 0 : rows.reduce((n, r) => n + (r.track === "no" || r.tracked ? 0 : r.track === "each" ? Math.round(Number(r.qty)) : 1), 0);
    const also = [added > 0 && `${added} in Products`, repeats && "reminder in Recurring"].filter(Boolean).join(", ");
    say(isNew ? (also ? `Saved. Also added: ${also}` : "Saved") : moved ? `Changes saved. ${moved} warranty ${moved === 1 ? "date" : "dates"} moved with the bill` : "Changes saved", undo);
    const next = docId && db.docs.find((d) => d.status === "review" && d.id !== docId);
    router.replace(next ? `/review?doc=${next.id}` : `/transactions/view?id=${id}${isNew ? "&new=1" : ""}`);
  });

  const sure = (c: Certainty | undefined) => (c === "guess" ? "Our best guess. Please check." : c === "missing" ? "Not found on the bill." : undefined);
  const c = extraction?.certainty;

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate className="space-y-7">
      {!!extraction?.issues.length && (
        <Notice><p className="font-bold">Check before saving</p><ul className="mt-1 list-disc pl-5">{extraction.issues.map((i) => <li key={i}>{i}</li>)}</ul></Notice>
      )}
      {corrected && (
        <Notice>
          <p>This looks like a corrected version of <b>{corrected.title}</b>, {money(corrected.total, corrected.currency)} on {pretty(corrected.date)}.</p>
          <Check label="Replace that record, so it is counted once. Both files and any payments you recorded are kept." checked={asCorrection} onChange={setAsCorrection} />
        </Notice>
      )}
      {keepProducts && <Notice>{oldProducts.length === 1 ? "The product" : `The ${oldProducts.length} products`} from the old record, with repairs and warranties, will be kept as they are.</Notice>}
      {dupes.length > 0 && (
        <Notice>
          <p className="font-bold">You may already have this one</p>
          <ul>{dupes.slice(0, 3).map((d) => <li key={d.transaction.id}><Link className="underline" href={`/transactions/view?id=${d.transaction.id}`}>{d.transaction.title}, {money(d.transaction.total, d.transaction.currency)} on {pretty(d.transaction.date)}</Link> has {d.reason}.</li>)}</ul>
          <p className="mt-1">You can still save it if it is a separate bill.</p>
        </Notice>
      )}

      <div className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <Text label="Title" value={t.title} onChange={(title) => up({ title })} error={show(errors.title)} placeholder="Groceries, dinner, rent" wrap="sm:col-span-2" />
        <Amount currency={t.currency} label="Amount" value={amt.total} onChange={(total) => setAmt({ ...amt, total })} error={show(errors.total)} hint={sure(c?.total) ?? (rows.length && !amt.total ? `The items add up to ${money_(suggested)}` : undefined)} />
        <Pick label="Type" value={t.type} onChange={(v) => up({ type: v as TxType })} options={TYPES} hint={isMoneyIn ? "Taken off your spending." : undefined} />
        {isMoneyIn && <Pick label="Refund for" value={t.refundOf} onChange={(refundOf) => { up({ refundOf }); setRefundIsRight(false); }} options={[["", "Not linked"], ...db.transactions.filter((x) => x.type === "purchase" || x.type === "expense").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200).map((x) => [x.id, `${pretty(x.date)}, ${x.title}, ${money(x.total, x.currency)}`] as const)]} />}
        <div>
          <Text label="Date" type="date" value={t.date} onChange={(date) => up({ date })} error={show(errors.date)} hint={t.date > addDays(today(), 1) ? "This date is in the future. Please check it." : extraction?.engine === "ocr" && c?.date === "guess" ? "Read from a photo. Please compare it with the bill." : !t.date && extraction?.dayMonth ? "Only the day and month could be read." : sure(c?.date)} />
          {!t.date && extraction?.dayMonth && <DidYouMean ask="Which year?" names={lastTimes(extraction.dayMonth).map((d) => pretty(d, ""))} onPick={(shown) => up({ date: lastTimes(extraction.dayMonth!).find((d) => pretty(d, "") === shown)! })} />}
        </div>
        <CategoryPick value={t.categoryId} hint={remembered ? "Filed the way you did last time." : undefined} onChange={(categoryId) => { setRemembered(false); up({ categoryId, chosenAt: categoryId ? Date.now() : undefined }); }} />
        <Field label="Merchant or provider" hint={sure(c?.merchant)}>{(a) => <><input className="control" list="merchants" value={t.merchant} onChange={(e) => up({ merchant: e.target.value })} onBlur={() => fromShop(t.merchant)} {...a} /><datalist id="merchants">{merchants.map((m) => <option key={m} value={m} />)}</datalist><DidYouMean names={spelling.get(t.merchant)} onPick={(merchant) => { up({ merchant, ...(t.title === t.merchant && { title: merchant }) }); fromShop(merchant); }} /></>}</Field>
        {(!pays || isMoneyIn) && <Pick label="Payment method" value={t.payMethod} onChange={(payMethod) => up({ payMethod })} options={[["", "Not recorded"], ...[...new Set([...METHODS, t.payMethod].filter(Boolean))].map((m) => [m, m] as const)]} />}
        {!isMoneyIn && !pays && <Pick label="Payment status" value={t.payStatus} onChange={(v) => (v === "partial" ? setPays([payRow({ method: t.payMethod, date: t.date })]) : up({ payStatus: v as Transaction["payStatus"] }))} options={[["paid", "Paid"], ["unpaid", "Not paid yet"], ["partial", "Partly paid"]]} />}
        {!isMoneyIn && !pays && t.payStatus === "paid" && <div className="sm:col-span-2"><Button look="text" onClick={() => setPays([payRow({ method: t.payMethod, date: t.date }), payRow({ date: t.date })])}><Split size={18} aria-hidden />Split into several payments</Button></div>}
        {!isMoneyIn && pays && <PaymentRows rows={pays} onChange={setPays} onSingle={() => { setPays(null); up({ payStatus: "paid", payMethod: pays[0]?.method ?? "" }); }} total={zero(effective)} currency={t.currency} error={show(errors.payments)} newDate={isNew ? t.date : today()} />}
        {!isMoneyIn && (pays ? sumOf(toPayments(pays)) < zero(effective) : t.payStatus !== "paid") && <Text label="Due date" type="date" value={t.dueDate} onChange={(dueDate) => up({ dueDate })} hint="We remind you 3 days before." />}
      </div>

      {tooMuchBack && original && (
        <Notice>
          <p>{alreadyBack > 0 ? `With the ${money_(alreadyBack)} already refunded, this comes to ${money_(alreadyBack + zero(effective))}` : `This refund is ${money_(zero(effective))}`}, but the bill was only {money_(original.total)}.</p>
          <Check label="The refund amount is right" checked={refundIsRight} onChange={setRefundIsRight} />
          {tried && !refundIsRight && <p className="font-semibold text-red">Correct the amount, or tick this to save it anyway.</p>}
        </Notice>
      )}
      {suggestion && <Notice><div className="flex flex-wrap items-center justify-between gap-2"><span>Is this a repair of your <b>{suggestion.name}</b>?</span><span className="flex flex-wrap gap-2"><Button onClick={() => setRepairOf(suggestion.id)}>Yes, link it</Button><Button look="text" onClick={() => setNotRepair(true)}>No</Button></span></div></Notice>}
      {repaired && isNew && (
        <Notice>
          <p>This goes into the repair history of <b>{repaired.name}</b>. {active ? `Its warranty runs until ${pretty(active.end)}, so ask whether this repair should be free.` : covers.length ? `Its warranty ended on ${pretty(covers[0].end)}.` : ""}</p>
          {cover && <Check label={`Add the ${cover.months}-month warranty on ${cover.covers.toLowerCase()}`} checked={addCover} onChange={setAddCover} />}
        </Notice>
      )}
      {t.currency !== own && <Notice>This record is in {symbolOf(t.currency)} ({t.currency}). It is saved with your bills, but totals and reports only add up {symbolOf(own)} ({own}).</Notice>}
      {template && !isMoneyIn && (linked === template.id
        ? <Notice><div className="flex flex-wrap items-center justify-between gap-2"><span>This will be recorded as a payment for <b>{template.title}</b>.</span><Button onClick={() => setNotLinked(true)}>It is something else</Button></div></Notice>
        : <Notice><div className="flex flex-wrap items-center justify-between gap-2"><span>Is this the bill for <b>{template.title}</b>, due {pretty(template.nextDue)}?</span><Button onClick={() => up({ recurringId: template.id })}>Yes, link it</Button></div></Notice>)}
      {canRepeat && <Check label="Comes every month. Add it to Recurring and remind me" checked={repeats} onChange={setRepeat} />}

      <fieldset>
        <div className="mb-2 flex items-center justify-between gap-3">
          <legend className="text-xl font-bold [font-stretch:112%]">Items</legend>
          <Button look="text" onClick={() => setRows([...rows, rowFrom({ categoryId: t.categoryId, kind: t.type === "purchase" ? "product" : "other" })])}><Plus size={18} aria-hidden />Add item</Button>
        </div>
        {!rows.length && <p className="text-soft">None listed. That is fine for things like rent, fuel or electricity.</p>}
        <ul className="space-y-3">
          {rows.map((r, n) => {
            const count = Number(r.qty);
            return (
              <li key={r.id} className={cx("panel p-4 sm:p-5", r.check && "border-2 !border-ink")}>
                <div className="flex items-end gap-2">
                  <Text label={`Item ${n + 1}`} wrap="flex-1" value={r.description} onChange={(description) => setRow(r.id, { description })} onBlur={() => setRow(r.id, filed(r, r.description))} />
                  <Button look="text" aria-label={`Remove item ${n + 1}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))}><Trash2 size={20} aria-hidden /></Button>
                </div>
                <DidYouMean names={spelling.get(r.description)} onPick={(description) => setRow(r.id, { description, ...filed(r, description) })} />
                <div className="mt-3 grid grid-cols-6 gap-3">
                  <Text wrap="col-span-2" label="Qty" inputMode="decimal" className="num" value={r.qty} onChange={(qty) => setRow(r.id, { qty })} />
                  <Amount currency={t.currency} wrap="col-span-2" label="Each" value={r.unitPrice} onChange={(unitPrice) => setRow(r.id, { unitPrice })} />
                  <Amount currency={t.currency} wrap="col-span-2" label="Total" value={r.total} onChange={(x) => setRow(r.id, { total: x })} />
                  <Pick wrap="col-span-3" label="Type" value={r.kind} onChange={(k) => setRow(r.id, { kind: k as ItemKind, track: trackFor(k as ItemKind, r.categoryId, Number(r.qty)) })} options={KINDS} />
                  <CategoryPick wrap="col-span-3" value={r.categoryId} hint={r.remembered ? "As you filed it last time." : r.similar ? "Like others you filed here." : undefined} onChange={(categoryId) => setRow(r.id, { categoryId, remembered: false, similar: false, chosenAt: categoryId ? Date.now() : undefined })} any="Same as bill" />
                </div>
                {r.tax > 0 && <p className="mt-2 text-soft">The total includes {money_(r.tax)} tax.</p>}
                {r.check && <p className="mt-2 font-semibold">Quantity × price does not equal this total. Please check it.</p>}
                {r.tracked && <p className="mt-2 text-soft">In Products.</p>}
                {r.kind === "product" && !r.tracked && !isMoneyIn && (
                  <div className="mt-2">
                    <Check label={count > 1 ? "Add these to Products" : "Add to Products"} checked={r.track !== "no"} onChange={(on) => setRow(r.id, { track: on ? "one" : "no" })} />
                    {r.track !== "no" && (
                      <div className="mt-1 grid gap-3 sm:grid-cols-3">
                        {count > 1 && Number.isInteger(count) && count <= 50 && <Pick label="How" value={r.track} onChange={(v) => setRow(r.id, { track: v as Track })} options={[["one", "One record for all"], ["each", `${count} separate records`]]} />}
                        <Text label="Warranty, in months" inputMode="numeric" value={r.warranty} onChange={(warranty) => setRow(r.id, { warranty: warranty.replace(/\D/g, "").slice(0, 3) })} hint="Leave empty if none" />
                        <Text label="Serial number" value={r.serial} onChange={(serial) => setRow(r.id, { serial })} hint={r.track === "each" ? "Separate several with commas" : undefined} />
                      </div>
                    )}
                    {r.track === "each" && r.serial.trim() && serialCount(r.serial) !== count && <p className="mt-2 font-semibold">{count} items but {serialCount(r.serial)} serial {serialCount(r.serial) === 1 ? "number" : "numbers"}. Please check.</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {show(errors.rows) && <p className="mt-2 font-semibold text-red">{errors.rows}</p>}
        {rows.length > 0 && amt.total && !Number.isNaN(total) && !agrees && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sun px-4 py-2 text-on-sun">
            <span>With tax and discount, the items come to <b className="num">{money_(suggested)}</b>, not {money_(total)}.</span>
            <Button look="text" onClick={() => setAmt({ ...amt, total: toInput(suggested) })}>Use {money_(suggested)}</Button>
          </div>
        )}
      </fieldset>

      <details className="panel px-4 py-1.5 sm:px-6" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
        <summary className="flex min-h-11 items-center font-semibold text-blue">More details</summary>
        <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Amount currency={t.currency} label="Tax" value={amt.tax} onChange={(x) => setAmt({ ...amt, tax: x })} error={show(errors.extras)} />
          <Amount currency={t.currency} label="Discount" value={amt.discount} onChange={(x) => setAmt({ ...amt, discount: x })} />
          <Amount currency={t.currency} label="Other charges" value={amt.charges} onChange={(x) => setAmt({ ...amt, charges: x })} />
          <Amount currency={t.currency} label="Round off" inputMode="text" value={amt.roundOff} onChange={(x) => setAmt({ ...amt, roundOff: x })} />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Pick label="Currency" value={t.currency} onChange={(currency) => up({ currency })} options={CURRENCY_CHOICES} />
          <Text label="Invoice number" value={t.invoiceNo} onChange={(invoiceNo) => up({ invoiceNo })} />
          <Text label="GSTIN" value={t.gstin} onChange={(gstin) => up({ gstin: gstin.toUpperCase() })} />
          <Text label="Billing period" value={t.period} onChange={(period) => up({ period })} placeholder="1 Nov to 30 Nov" />
          {db.recurring.length > 0 && !isMoneyIn && <Pick label="Part of a recurring bill" value={t.recurringId} onChange={(recurringId) => up({ recurringId })} options={[["", "No"], ...db.recurring.map((r) => [r.id, r.title] as const)]} />}
          {db.products.length > 0 && !isMoneyIn && <Pick label="Repair of a product I own" value={repairOf} onChange={setRepairOf} options={[["", "No"], ...db.products.map((p) => [p.id, p.name] as const)]} hint="Adds it to the product's history. The cost is counted once." />}
          <Area label="Notes" wrap="pb-4 sm:col-span-2" value={t.notes} onChange={(notes) => up({ notes })} />
        </div>
      </details>

      <div>
        <Files files={files} onChange={setFiles} label={docId || attached.length ? "Attach another file" : "Attach a file"} />
        {attached.length > 0 && <p className="mt-1 text-sm text-soft">Already attached: {attached.map((a) => a.doc.name).join(", ")}</p>}
      </div>

      <div className="sticky bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] z-10 -mx-1 flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper py-2.5 pr-2.5 pl-4 sm:mx-0 lg:bottom-4 lg:pl-6 shadow-[0_18px_36px_-18px_var(--lift),0_2px_6px_var(--lift)]">
        <span className="num min-w-0 text-xl font-bold">{money_(zero(effective))}</span>
        <div className="flex gap-2">
          <Button onClick={() => router.back()}>Cancel</Button>
          <Button look="main" type="submit" disabled={busy}>{busy ? "Saving" : isNew && dupes.length ? "Save as a separate bill" : isNew ? "Save record" : "Save changes"}</Button>
        </div>
      </div>
    </form>
  );
}

export function Files({ files, onChange, label }: { files: File[]; onChange: (f: File[]) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="btn btn-line cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-blue">
        <Paperclip size={18} aria-hidden />{label}
        <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { onChange([...files, ...(e.target.files ?? [])]); e.target.value = ""; }} />
      </label>
      {files.map((f, i) => (
        <span key={i} className="inline-flex max-w-full items-center rounded-lg bg-wash pl-3">
          <span className="truncate">{f.name}</span>
          <button type="button" className="grid size-11 shrink-0 place-items-center" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, k) => k !== i))}><X size={18} aria-hidden /></button>
        </span>
      ))}
    </div>
  );
}
