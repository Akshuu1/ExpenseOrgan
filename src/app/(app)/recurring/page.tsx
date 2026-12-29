"use client";
import { CalendarPlus, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DateLeaf } from "@/components/category-badge";
import { ReminderRow } from "@/components/lists";
import { Amount, Button, CategoryPick, Dialog, Empty, LinkButton, Page, Pick, say, Section, Tag, Text, useBusy } from "@/components/ui";
import { addDays, nextOccurrence, pretty, relative, today } from "@/lib/dates";
import { download } from "@/lib/files";
import { CURRENCY_CHOICES, money, toInput, toPaise } from "@/lib/money";
import { allReminders, toCalendar } from "@/lib/reminders";
import { commit, newId, settingsOf, useDB, type Op } from "@/lib/store";
import type { Frequency, Recurring } from "@/lib/types";

const FREQ: [Frequency, string][] = [["weekly", "Every week"], ["monthly", "Every month"], ["quarterly", "Every 3 months"], ["halfyearly", "Every 6 months"], ["yearly", "Every year"], ["custom", "Every few days"]];
const PER_YEAR = { weekly: 52, monthly: 12, quarterly: 4, halfyearly: 2, yearly: 1 };

export default function RecurringPage() {
  const db = useDB();
  const { currency } = settingsOf(db);
  const [edit, setEdit] = useState<Recurring | "new" | null>(null);
  const [busy, run] = useBusy();
  const list = [...db.recurring].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDue.localeCompare(b.nextDue));
  const monthly = list.filter((r) => r.active && (r.currency ?? currency) === currency).reduce((a, r) => a + r.amount * (r.frequency === "custom" ? 365 / r.customDays : PER_YEAR[r.frequency]) / 12, 0);
  const reminders = allReminders(db);

  return (
    <Page title="Recurring bills" actions={<>
      {reminders.length > 0 && <Button onClick={() => run(() => download(new Blob([toCalendar(reminders)], { type: "text/calendar" }), "reminders.ics"))}><CalendarPlus size={18} aria-hidden />Add to calendar</Button>}
      <Button look="main" onClick={() => setEdit("new")}><Plus size={18} aria-hidden />New</Button>
    </>}>
      {!list.length ? <Empty title="Nothing repeats yet" action={<Button look="main" onClick={() => setEdit("new")}>Add a recurring bill</Button>}>Add rent, internet or a subscription once. You will see it before it is due, and record each payment in two taps.</Empty> : <>
        <p className="mb-4">About <b className="num">{money(Math.round(monthly), currency, true)}</b> a month in total.</p>
        <ul className="rows">
          {list.map((r) => {
            const past = db.transactions.filter((t) => t.recurringId === r.id).sort((a, b) => b.date.localeCompare(a.date));
            const late = r.active && r.nextDue < today();
            return (
              <li key={r.id} className="py-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <DateLeaf date={r.nextDue} late={late} />
                  <div className="min-w-0 flex-1 basis-56">
                    <h2 className="text-lg">{r.title} {!r.active && <Tag>Paused</Tag>} {late && <Tag tone="red">Overdue</Tag>}</h2>
                    <p className="text-soft"><span className="num font-semibold text-ink">{money(r.amount, r.currency ?? currency)}</span> {r.frequency === "custom" ? `every ${r.customDays} days` : FREQ.find(([f]) => f === r.frequency)![1].toLowerCase()}{r.active && `, next ${pretty(r.nextDue)} (${relative(r.nextDue)})`}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {r.active && <LinkButton look="soft" href={`/add?recurring=${r.id}`}>Record payment</LinkButton>}
                    {r.active && <Button disabled={busy} onClick={() => run(async () => say(`Skipped ${pretty(r.nextDue)}`, await commit([{ table: "recurring", put: { ...r, nextDue: nextOccurrence(r.start, r.frequency, r.customDays, r.nextDue) } }])))}>Skip</Button>}
                    <Button aria-label={`Edit ${r.title}`} onClick={() => setEdit(r)}><Pencil size={18} aria-hidden /></Button>
                  </div>
                </div>
                {past.length > 0 && <details><summary className="flex min-h-11 items-center text-soft hover:text-ink sm:pl-[4.5rem]">{past.length} past {past.length === 1 ? "payment" : "payments"}</summary><ul className="sm:pl-[4.5rem]">{past.map((t) => <li key={t.id}><Link href={`/transactions/view?id=${t.id}`} className="flex min-h-11 max-w-md items-center justify-between hover:underline"><span>{pretty(t.date)}{t.payStatus !== "paid" && " (not paid yet)"}</span><span className="num">{money(t.total, t.currency)}</span></Link></li>)}</ul></details>}
              </li>
            );
          })}
        </ul>
      </>}
      {reminders.length > 0 && <Section title="Everything coming up"><div className="rows">{reminders.slice(0, 30).map((r) => <ReminderRow key={r.id} r={r} currency={currency} />)}</div><p className="mt-3 max-w-[65ch] text-soft">Reminders show inside the app. To get an alert when it is closed, use “Add to calendar” and your phone will notify you.</p></Section>}
      {edit && <Editor r={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function Editor({ r, onClose }: { r: Recurring | null; onClose: () => void }) {
  const db = useDB();
  const [busy, run] = useBusy();
  const [f, setF] = useState(() => ({ title: r?.title ?? "", merchant: r?.merchant ?? "", categoryId: r?.categoryId ?? "", amount: toInput(r?.amount ?? 0), frequency: r?.frequency ?? ("monthly" as Frequency), customDays: String(r?.customDays ?? 28), currency: r?.currency ?? settingsOf(db).currency, nextDue: r?.nextDue ?? today(), remindDays: String(r?.remindDays ?? 3), active: r?.active ?? true }));
  const [tried, setTried] = useState(false);
  const amount = toPaise(f.amount);
  const err = { title: f.title.trim() ? "" : "Give it a name.", amount: amount > 0 ? "" : "Enter an amount.", nextDue: f.nextDue ? "" : "Pick a date.", customDays: f.frequency !== "custom" || Number(f.customDays) >= 1 ? "" : "At least 1." };
  const save = () => run(async () => {
    setTried(true);
    if (Object.values(err).some(Boolean)) return;
    // Changing the date or rhythm restarts the count from the new date.
    const moved = !r || r.nextDue !== f.nextDue || r.frequency !== f.frequency || r.customDays !== Number(f.customDays);
    const row: Recurring = { currency: f.currency, id: r?.id ?? newId(), title: f.title.trim(), merchant: f.merchant.trim(), categoryId: f.categoryId || "other/miscellaneous", amount, frequency: f.frequency, customDays: Math.max(1, Math.round(Number(f.customDays)) || 28), start: moved ? f.nextDue : r.start, nextDue: f.nextDue, remindDays: Math.max(0, Math.round(Number(f.remindDays)) || 0), active: f.active };
    say("Saved", await commit([{ table: "recurring", put: row }]));
    onClose();
  });
  const remove = () => run(async () => {
    const ops: Op[] = [{ table: "recurring", del: r!.id }, ...db.transactions.filter((t) => t.recurringId === r!.id).map((t) => ({ table: "transactions" as const, put: { ...t, recurringId: "" } }))];
    say("Deleted. Past payments are kept.", await commit(ops));
    onClose();
  });
  return (
    <Dialog title={r ? "Edit recurring bill" : "New recurring bill"} onClose={onClose}>
      <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Text wrap="sm:col-span-2" label="Name" value={f.title} onChange={(title) => setF({ ...f, title })} error={tried ? err.title : ""} placeholder="Rent, broadband, Netflix" />
        <Amount currency={f.currency} label="Expected amount" value={f.amount} onChange={(x) => setF({ ...f, amount: x })} error={tried ? err.amount : ""} />
        <Pick label="Currency" value={f.currency} onChange={(currency) => setF({ ...f, currency })} options={CURRENCY_CHOICES} />
        <Text label="Next due" type="date" value={f.nextDue} onChange={(nextDue) => setF({ ...f, nextDue })} error={tried ? err.nextDue : ""} />
        <Pick label="Repeats" value={f.frequency} onChange={(v) => setF({ ...f, frequency: v as Frequency })} options={FREQ} />
        {f.frequency === "custom" && <Text label="Days between" inputMode="numeric" value={f.customDays} onChange={(customDays) => setF({ ...f, customDays })} error={tried ? err.customDays : ""} />}
        <Text label="Remind me, days before" inputMode="numeric" value={f.remindDays} onChange={(remindDays) => setF({ ...f, remindDays })} />
        <Text label="Provider" value={f.merchant} onChange={(merchant) => setF({ ...f, merchant })} hint="Used to match uploaded bills." />
        <CategoryPick value={f.categoryId} onChange={(categoryId) => setF({ ...f, categoryId })} />
        <div className="mt-2 flex flex-wrap gap-2 sm:col-span-2">
          <Button look="main" type="submit" disabled={busy}>Save</Button>
          {r && <Button onClick={() => run(async () => { say(r.active ? "Paused" : "Resumed", await commit([{ table: "recurring", put: { ...r, active: !r.active, nextDue: r.active || r.nextDue >= today() ? r.nextDue : nextOccurrence(r.start, r.frequency, r.customDays, addDays(today(), -1)) } }])); onClose(); })}>{r.active ? "Pause" : "Resume"}</Button>}
          {r && <Button className="ml-auto" disabled={busy} onClick={remove}><Trash2 size={18} aria-hidden />Delete</Button>}
        </div>
      </form>
    </Dialog>
  );
}
