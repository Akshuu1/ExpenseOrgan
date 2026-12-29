"use client";
import Link from "next/link";
import { useState } from "react";
import { ProductArt } from "@/components/art";
import { RankBars, TrendBars } from "@/components/charts";
import { ProductPhoto } from "@/components/product-photo";
import { BillRow, ReminderRow } from "@/components/lists";
import { Button, LinkButton, Page, Pick, Roll, say, Section, Text, useBusy } from "@/components/ui";
import { CURRENCY_CHOICES, money } from "@/lib/money";
import { allReminders, dueNow, warrantyStatus } from "@/lib/reminders";
import { byCategory, inRange, owed, presetRange, spent, trend, type Preset } from "@/lib/reports";
import { sampleData } from "@/lib/sample";
import { newestFirst } from "@/lib/search";
import { currencyOf, allCategories, commit, settingsOf, useDB } from "@/lib/store";

export default function Home() {
  const db = useDB();
  const me = settingsOf(db);
  const [preset, setPreset] = useState<Preset>("month");
  if (!me.onboarded && !db.transactions.length && !db.docs.length) return <Welcome />;

  const range = presetRange(preset);
  const { rows, otherCurrency } = inRange(db.transactions, range, me.currency);
  const unpaid = db.transactions.filter((t) => t.currency === me.currency).reduce((a, t) => a + owed(t), 0);
  const cats = byCategory(rows, db.items, allCategories(db));
  const due = dueNow(db);
  const later = allReminders(db).filter((r) => !due.some((d) => d.id === r.id) && r.kind !== "warranty").slice(0, 4);
  const waiting = db.docs.filter((d) => d.status === "review");
  const recent = [...db.transactions].sort(newestFirst).slice(0, 9);
  const guarded = db.warranties.filter((w) => ["active", "expiring"].includes(warrantyStatus(w, db.claims))).length;

  return (
    <Page title={me.name ? `Hello, ${me.name}` : "Home"}>
      {waiting.length > 0 && (
        <Link href={`/review?doc=${waiting[0].id}`} className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-xl bg-pink px-5 py-3 font-semibold text-on-pink hover:underline">
          <span>{waiting.length === 1 ? "One bill is waiting" : `${waiting.length} bills are waiting`} for you to check</span><span>Check now</span>
        </Link>
      )}
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="relative isolate">
          {/* the pink and yellow copies underneath */}
          <div aria-hidden className="absolute inset-0 -z-10 translate-y-1 rotate-[1.4deg] rounded-2xl bg-yellow" />
          <div aria-hidden className="absolute inset-0 -z-10 rotate-[-1.1deg] rounded-2xl bg-pink" />
          <section className="on-field h-full rounded-2xl bg-field p-6 text-on-field sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-field-soft">Spent {preset === "month" ? "this month" : preset === "last" ? "last month" : "this year"}</h2>
              <p className="num mt-1 text-[2.75rem] leading-none font-extrabold tracking-tight [font-stretch:115%] sm:text-[3.5rem]"><Roll value={spent(rows)} format={(n) => money(n, me.currency, true)} /></p>
            </div>
            <div role="group" aria-label="Period" className="flex rounded-full bg-[rgb(0_0_0/0.25)] p-1">
              {([["month", "Month"], ["last", "Last"], ["year", "Year"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={v === preset} onClick={() => setPreset(v)} className={`min-h-9 rounded-full px-3.5 font-semibold ${v === preset ? "bg-on-field text-[#14152b]" : ""}`}>{l}</button>)}
            </div>
          </div>
          <div className="mt-7">{rows.length ? <TrendBars onField points={trend(rows, range, preset === "year" ? "month" : "day")} currency={me.currency} /> : <p className="pb-6 text-field-soft">Nothing recorded in this period yet.</p>}</div>
          {(unpaid > 0 || otherCurrency > 0) && <p className="mt-4 text-field-soft">{unpaid > 0 && <>You still owe <b className="num text-on-field">{money(unpaid, me.currency)}</b> on unpaid bills. </>}{otherCurrency > 0 && `${otherCurrency} in other currencies not counted.`}</p>}
          </section>
        </div>

        <section className="self-start rounded-2xl bg-yellow p-6 text-on-yellow">
          <h2 className="text-xl">{due.length ? "Needs attention" : "All clear"}</h2>
          {due.length ? <div className="-mx-2 mt-2">{due.slice(0, 5).map((r) => <ReminderRow key={r.id} r={r} currency={me.currency} />)}</div> : <p className="mt-2">Nothing is due and no warranty is about to end.</p>}
          {due.length > 5 && <Link href="/recurring" className="mt-1 inline-flex min-h-11 items-center font-semibold underline">See all {due.length}</Link>}
        </section>
      </div>

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <Section title="Latest records" action={<Link className="link" href="/transactions">See all</Link>}>
          {recent.length ? <div className="rows -mx-2">{recent.map((t) => <BillRow key={t.id} t={t} />)}</div> : <p className="text-soft">Your first record will show here. <Link className="link" href="/add">Add one</Link></p>}
        </Section>
        <div className="space-y-10">
          {cats.length > 0 && <Section title="Where it went" action={<Link className="link" href="/reports">Reports</Link>}><RankBars badges slices={cats} currency={me.currency} limit={5} /></Section>}
          <Section className="!mt-0" title="Coming up" action={<Link className="link" href="/recurring">Recurring bills</Link>}>
            {later.length ? <div className="-mx-2">{later.map((r) => <ReminderRow key={r.id} r={r} currency={me.currency} />)}</div> : <p className="text-soft">Add rent, internet or subscriptions and they show up here before they are due.</p>}
          </Section>
          <Section className="!mt-0" title="Things you own" action={<Link className="link" href="/products">Products</Link>}>
            {db.products.length ? <ul className="rows">{[...db.products].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.purchaseDate.localeCompare(a.purchaseDate)).slice(0, 3).map((p) => <li key={p.id}><Link className="group flex min-h-16 items-center gap-3 py-2" href={`/products/view?id=${p.id}`}><ProductPhoto product={p} className="h-12 w-16 shrink-0 rounded-lg" /><span className="min-w-0 flex-1 truncate font-semibold group-hover:underline">{p.name}</span><span className="num text-soft">{p.price ? money(p.price, currencyOf(db, p)) : ""}</span></Link></li>)}</ul> : <p className="text-soft">Track a fridge, phone or bike to keep its warranty and repairs together.</p>}
            {guarded > 0 && <p className="mt-1 text-soft">{guarded} {guarded === 1 ? "warranty" : "warranties"} still running.</p>}
          </Section>
        </div>
      </div>
    </Page>
  );
}

function Welcome() {
  const db = useDB();
  const [busy, run] = useBusy();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const start = (sample: boolean) => run(async () => {
    await commit([{ table: "settings", put: { ...settingsOf(db), name: name.trim(), currency: sample ? "INR" : currency, onboarded: true } }, ...(sample ? sampleData() : [])]);
    if (sample) say("Sample records added. Remove them any time in Settings.");
  });
  return (
    <Page narrow title="Welcome. Let’s set up.">
      <div aria-hidden className="mb-7 flex justify-center gap-2 overflow-hidden rounded-2xl bg-[#ffcfe0] pt-7">{["refrigerators", "laptops", "furniture", "smartphones", "washing-machines"].map((k, i) => <ProductArt key={k} categoryId={k} className={`w-36 shrink-0 sm:w-1/4 ${i > 2 ? "hidden sm:block" : ""}`} />)}</div>
      <p className=" max-w-[60ch] text-soft">No account needed. Everything you add stays in this browser, on this device.</p>
      <form className="mt-7 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void start(false); }}>
        <Text label="Your name (optional)" autoComplete="given-name" value={name} onChange={setName} />
        <Pick label="Currency" value={currency} onChange={setCurrency} options={CURRENCY_CHOICES} />
        <div className="mt-2 flex flex-wrap gap-3 sm:col-span-2">
          <Button look="main" type="submit" disabled={busy}>Start fresh</Button>
          <Button disabled={busy} onClick={() => start(true)}>Look around with sample records</Button>
        </div>
      </form>
      <p className="mt-9 text-soft">Moving from another device? <LinkButton look="text" href="/settings">Restore a backup</LinkButton></p>
    </Page>
  );
}
