"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { pretty, today } from "@/lib/dates";
import { money, toInput, toPaise } from "@/lib/money";
import { METHODS, paymentsOf, sumOf, withPayments } from "@/lib/payments";
import { owed } from "@/lib/reports";
import { commit, newId } from "@/lib/store";
import type { Payment, Transaction } from "@/lib/types";
import { Amount, Button, Dialog, Pick, say, Text, useBusy } from "./ui";

export type PayRow = { key: string; amount: string; method: string; date: string };
export const payRow = (p: Partial<Payment> = {}): PayRow => ({ key: newId(), amount: p.amount ? toInput(p.amount) : "", method: p.method ?? "", date: p.date ?? "" });
export const toPayments = (rows: PayRow[]): Payment[] => rows.map((r) => ({ amount: r.amount.trim() ? toPaise(r.amount) : 0, method: r.method, date: r.date }));

const methodChoices = (now: string) => [["", "Not recorded"], ...[...new Set([...METHODS, now].filter(Boolean))].map((m) => [m, m] as const)] as const;

export function paymentsError(rows: PayRow[], total: number, currency: string): string {
  const list = toPayments(rows);
  if (list.some((p) => !(p.amount > 0))) return "Each payment needs an amount above zero.";
  const over = sumOf(list) - total;
  return over > 0 ? `The payments add up to ${money(sumOf(list), currency)}, which is ${money(over, currency)} more than the bill.` : "";
}

/** Several payments on one bill, each with its own amount, method and date. */
export function PaymentRows({ rows, onChange, onSingle, total, currency, error, newDate }: { rows: PayRow[]; onChange: (rows: PayRow[]) => void; onSingle: () => void; total: number; currency: string; error: string; newDate: string }) {
  const paid = sumOf(toPayments(rows).filter((p) => p.amount > 0));
  const left = (Number.isNaN(total) ? 0 : total) - paid;
  const set = (key: string, p: Partial<PayRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  return (
    <fieldset className="rounded-xl bg-wash p-4 sm:col-span-2">
      <legend className="sr-only">Payments</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4" aria-live="polite">
        <span className="font-bold" aria-hidden>Payments</span>
        <span className="num">{money(paid, currency)} paid{left > 0 ? <>, <b>{money(left, currency)} left</b></> : left < 0 ? <>, <b className="text-red">{money(-left, currency)} too much</b></> : ", nothing left"}</span>
      </div>
      <ul className="mt-3 space-y-4">
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-end gap-x-2 gap-y-3 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.1fr)_2.75rem]">
            <Amount currency={currency} label={`Payment ${i + 1}`} value={r.amount} onChange={(amount) => set(r.key, { amount })} wrap="max-sm:col-span-2" />
            <Pick label="Paid with" value={r.method} onChange={(method) => set(r.key, { method })} options={methodChoices(r.method)} wrap="max-sm:col-span-2" />
            <Text label="Paid on" type="date" value={r.date} onChange={(date) => set(r.key, { date })} />
            <button type="button" aria-label={`Remove payment ${i + 1}`} onClick={() => (rows.length > 1 ? onChange(rows.filter((x) => x.key !== r.key)) : onSingle())} className="grid size-11 place-items-center rounded-lg hover:bg-[rgb(0_0_0/0.06)]"><X size={20} aria-hidden /></button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 font-semibold text-red">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => onChange([...rows, payRow({ amount: Math.max(0, left), date: newDate })])}><Plus size={18} aria-hidden />Add a payment</Button>
        <Button look="text" onClick={onSingle}>Back to one payment</Button>
      </div>
    </fieldset>
  );
}

/** Pay all or part of what is still owed. */
export function PayDialog({ t, onClose }: { t: Transaction; onClose: () => void }) {
  const [busy, run] = useBusy();
  const left = owed(t);
  const [r, setR] = useState(() => payRow({ amount: left, date: today() }));
  const [tried, setTried] = useState(false);
  const [p] = toPayments([r]);
  const error = !(p.amount > 0) ? "Enter an amount above zero." : p.amount > left ? `Only ${money(left, t.currency)} is left to pay.` : "";
  const save = () => run(async () => {
    setTried(true);
    if (error) return;
    const next = withPayments(t, [...paymentsOf(t), p]);
    const was = JSON.stringify(t);
    const undo = await commit([{ table: "transactions", put: next }], { table: "transactions", id: t.id, ok: (x) => JSON.stringify(x) === was, message: "This bill was changed in another tab just now, so the payment was not added. Check it and try again." });
    onClose();
    say(owed(next) ? `Payment added. ${money(owed(next), t.currency)} left` : "Payment added. Nothing left to pay", undo);
  });
  return (
    <Dialog title="Record a payment" onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Amount currency={t.currency} label="Amount" value={r.amount} onChange={(amount) => setR({ ...r, amount })} error={tried ? error : ""} hint={`${money(left, t.currency)} is left to pay.`} wrap="sm:col-span-2" />
        <Pick label="Paid with" value={r.method} onChange={(method) => setR({ ...r, method })} options={methodChoices(r.method)} />
        <Text label="Paid on" type="date" value={r.date} onChange={(date) => setR({ ...r, date })} />
        <div className="flex gap-2 sm:col-span-2"><Button look="main" type="submit" disabled={busy}>Add payment</Button><Button onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  );
}

/** The payments as printed on the paper bill. Left out when one payment on the bill's own date says it all. */
export function PaymentList({ t }: { t: Transaction }) {
  const list = paymentsOf(t);
  const left = owed(t);
  if (!list.length || (list.length === 1 && !left && (!t.payments || list[0].date === t.date))) return null;
  return (
    <>
      {list.map((p, i) => <div key={i} className="flex justify-between gap-4"><dt>{p.method || "Paid"}{p.date ? `, ${pretty(p.date)}` : ", date not recorded"}</dt><dd className="num">{money(p.amount, t.currency)}</dd></div>)}
      {left > 0 && <div className="flex justify-between gap-4 font-bold"><dt>Still to pay</dt><dd className="num">{money(left, t.currency)}</dd></div>}
    </>
  );
}
