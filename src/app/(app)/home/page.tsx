"use client";
import { CalendarClock, FileUp, PenLine, Refrigerator, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ProductArt } from "@/components/art";
import { RankBars, TrendBars } from "@/components/charts";
import { ProductPhoto } from "@/components/product-photo";
import { BillRow, ReminderRow } from "@/components/lists";
import { Button, LinkButton, Page, Pick, Roll, say, Section, Text, useBusy } from "@/components/ui";
import { today } from "@/lib/dates";
import { CURRENCY_CHOICES, money } from "@/lib/money";
import { allReminders, dueNow, warrantyStatus } from "@/lib/reminders";
import { byCategory, inRange, owed, presetRange, spent, trend, type Preset } from "@/lib/reports";
import { sampleData } from "@/lib/sample";
import { newestFirst } from "@/lib/search";
import { currencyOf, allCategories, commit, settingsOf, useDB } from "@/lib/store";

const SHORTCUTS = [
  ["/add", "Upload a bill", FileUp, "bg-sky text-on-sky"],
  ["/add?type=expense", "Type an expense", PenLine, "bg-sun text-on-sun"],
  ["/products/edit", "Add a product", Refrigerator, "bg-rose text-on-rose"],
  ["/recurring", "Recurring bills", CalendarClock, "bg-mint text-on-mint"],
] as const;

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
  // How this month compares with the same days of last month.
  const last = presetRange("last");
  const before = preset === "month" ? spent(inRange(db.transactions, { from: last.from, to: last.from.slice(0, 8) + today().slice(8) }, me.currency).rows) : 0;
  const gap = spent(inRange(db.transactions, { from: range.from, to: today() }, me.currency).rows) - before;
  const recent = [...db.transactions].sort(newestFirst).slice(0, 9);
  const guarded = db.warranties.filter((w) => ["active", "expiring"].includes(warrantyStatus(w, db.claims))).length;

  return (
    <Page title={me.name ? `Hello, ${me.name}` : "Home"}>
      {waiting.length > 0 && (
        <Link href={`/review?doc=${waiting[0].id}`} className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-rose py-3 pr-3 pl-5 font-semibold text-on-rose hover:underline">
          <span>{waiting.length === 1 ? "One bill is waiting" : `${waiting.length} bills are waiting`} for you to check</span><span className="shrink-0 rounded-full bg-paper px-3.5 py-1.5 text-ink">Check now</span>
        </Link>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <section className="on-field rounded-3xl bg-field bg-linear-to-br from-[#2b3fe6] to-[#1b29b0] p-6 text-on-field shadow-[0_24px_40px_-28px_#2336d9] sm:p-8 dark:from-[#2a39c8] dark:to-[#161f78]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-field-soft">Spent {preset === "month" ? "this month" : preset === "last" ? "last month" : "this year"}</h2>
              <p className="num mt-1 text-[2.75rem] leading-none font-extrabold tracking-tight [font-stretch:115%] sm:text-[3.5rem]"><Roll value={spent(rows)} format={(n) => money(n, me.currency, true)} /></p>
              {before > 0 && Math.abs(gap) >= 100 && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[rgb(255_255_255/0.14)] py-1 pr-3 pl-2.5 text-[0.9375rem]">{gap > 0 ? <TrendingUp size={17} aria-hidden /> : <TrendingDown size={17} aria-hidden />}<span><b className="num">{money(Math.abs(gap), me.currency, true)}</b> {gap > 0 ? "more" : "less"} than by this day last month</span></p>}
            </div>
            <div role="group" aria-label="Period" className="flex rounded-full bg-[rgb(0_0_0/0.25)] p-1">
              {([["month", "Month"], ["last", "Last"], ["year", "Year"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={v === preset} onClick={() => setPreset(v)} className={`min-h-9 rounded-full px-3.5 font-semibold ${v === preset ? "bg-on-field text-[#14152b]" : ""}`}>{l}</button>)}
            </div>
          </div>
          <div className="mt-7">{rows.length ? <TrendBars onField points={trend(rows, range, preset === "year" ? "month" : "day")} currency={me.currency} /> : <p className="pb-6 text-field-soft">Nothing recorded in this period yet.</p>}</div>
          {(unpaid > 0 || otherCurrency > 0) && <p className="mt-4 text-field-soft">{unpaid > 0 && <>You still owe <b className="num text-on-field">{money(unpaid, me.currency)}</b> on unpaid bills. </>}{otherCurrency > 0 && `${otherCurrency} in other currencies not counted.`}</p>}
        </section>

        <section className="panel p-5 sm:p-6">
          <h2 className="flex items-center gap-2.5 text-xl">{due.length ? "Needs attention" : "All clear"}{due.length > 0 && <span className="num grid h-7 min-w-7 place-items-center rounded-full bg-yellow px-2 text-sm text-on-yellow">{due.length}</span>}</h2>
          {due.length ? <div className="-mx-2 mt-2">{due.slice(0, 5).map((r) => <ReminderRow key={r.id} r={r} currency={me.currency} />)}</div> : <p className="mt-2 text-soft">Nothing is due and no warranty is about to end.</p>}
          {due.length > 5 && <Link href="/recurring" className="mt-1 inline-flex min-h-11 items-center link">See all {due.length}</Link>}
        </section>
      </div>

      <nav aria-label="Shortcuts" className="mt-5 grid grid-cols-4 gap-2.5 sm:gap-5">
        {SHORTCUTS.map(([href, label, Icon, look]) => (
          <Link key={href} href={href} className="group panel flex min-h-24 flex-col items-center justify-center gap-2 px-1 py-3 text-center text-[0.9375rem] leading-tight font-semibold transition-colors hover:border-edge sm:min-h-16 sm:flex-row sm:justify-start sm:gap-3 sm:px-4 sm:text-left">
            <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:-translate-y-0.5 ${look}`}><Icon size={21} /></span>{label}
          </Link>
        ))}
      </nav>

      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-9 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <Section title="Latest records" action={<Link className="link" href="/transactions">See all</Link>}>
          {recent.length ? <div className="rows">{recent.map((t) => <BillRow key={t.id} t={t} />)}</div> : <p className="text-soft">Your first record will show here. <Link className="link" href="/add">Add one</Link></p>}
        </Section>
        <div className="space-y-5 lg:mt-[3.25rem]">
          {cats.length > 0 && <Section card title="Where it went" action={<Link className="link" href="/reports">Reports</Link>}><RankBars badges slices={cats} currency={me.currency} limit={5} /></Section>}
          <Section card className="!mt-0" title="Coming up" action={<Link className="link" href="/recurring">Recurring bills</Link>}>
            {later.length ? <div className="-mx-2">{later.map((r) => <ReminderRow key={r.id} r={r} currency={me.currency} />)}</div> : <p className="text-soft">Add rent, internet or subscriptions and they show up here before they are due.</p>}
          </Section>
          <Section card className="!mt-0" title="Things you own" action={<Link className="link" href="/products">Products</Link>}>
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
