"use client";
import { CheckCircle2, PenLine, Refrigerator, ScanLine, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ProductArt } from "@/components/art";
import { categoryLook } from "@/components/category-badge";
import { RunningTotal } from "@/components/charts";
import { FirstSteps } from "@/components/first-steps";
import { ProductPhoto } from "@/components/product-photo";
import { BillRow, ReminderCard, ReminderRow } from "@/components/lists";
import { Button, LinkButton, Page, Pick, Roll, say, Section, Tabs, Text, useBusy } from "@/components/ui";
import { today } from "@/lib/dates";
import { CURRENCY_CHOICES, money } from "@/lib/money";
import { allReminders, dueNow, warrantyStatus } from "@/lib/reminders";
import { byCategory, inRange, owed, presetRange, spent, trend, type Preset } from "@/lib/reports";
import { sampleData } from "@/lib/sample";
import { newestFirst } from "@/lib/search";
import { currencyOf, allCategories, commit, settingsOf, useDB } from "@/lib/store";

/** How the category tiles share six columns on a wide screen, for one to five of them. */
const SPANS: Record<number, string[]> = { 1: ["sm:col-span-6"], 2: ["sm:col-span-3", "sm:col-span-3"], 3: ["sm:col-span-2", "sm:col-span-2", "sm:col-span-2"], 4: ["sm:col-span-3", "sm:col-span-3", "sm:col-span-3", "sm:col-span-3"], 5: ["sm:col-span-3", "sm:col-span-3", "sm:col-span-2", "sm:col-span-2", "sm:col-span-2"] };

export default function Home() {
  const db = useDB();
  const me = settingsOf(db);
  const [preset, setPreset] = useState<Preset>("month");
  if (!me.onboarded && !db.transactions.length && !db.docs.length) return <Welcome />;

  const range = presetRange(preset);
  const { rows, otherCurrency } = inRange(db.transactions, range, me.currency);
  const unpaid = db.transactions.filter((t) => t.currency === me.currency).reduce((a, t) => a + owed(t), 0);
  const cats = byCategory(rows, db.items, allCategories(db));
  const tiles = cats.filter((c) => c.amount > 0).slice(0, 5);
  const whole = cats.reduce((a, c) => a + Math.max(0, c.amount), 0);
  const share = (n: number) => (n / whole < 0.01 ? "<1%" : `${Math.round((n / whole) * 100)}%`);
  const due = dueNow(db);
  const later = allReminders(db).filter((r) => !due.some((d) => d.id === r.id) && r.kind !== "warranty").slice(0, 4);
  const waiting = db.docs.filter((d) => d.status === "review");
  // How this month compares with the same days of last month.
  const last = presetRange("last");
  const before = preset === "month" ? spent(inRange(db.transactions, { from: last.from, to: last.from.slice(0, 8) + today().slice(8) }, me.currency).rows) : 0;
  const gap = spent(inRange(db.transactions, { from: range.from, to: today() }, me.currency).rows) - before;
  // The line stops today, or at the last record if one is dated ahead, so its end always matches the total above it.
  const points = trend(rows, range, preset === "year" ? "month" : "day");
  const reach = [today(), ...rows.map((t) => t.date)].sort().at(-1)!;
  const until = points.filter((p) => p.key <= reach).length;
  const recent = [...db.transactions].sort(newestFirst).slice(0, 9);
  const fresh = !db.transactions.length && !db.products.length && !db.recurring.length;
  const guarded = db.warranties.filter((w) => ["active", "expiring"].includes(warrantyStatus(w, db.claims))).length;

  return (
    <Page title={me.name ? `Hello, ${me.name}` : "Home"}>
      {waiting.length > 0 && (
        <Link href={`/review?doc=${waiting[0].id}`} className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-2xl bg-rose py-3 pr-3 pl-5 font-semibold text-on-rose hover:underline">
          <span>{waiting.length === 1 ? "One bill is waiting" : `${waiting.length} bills are waiting`} for you to check</span><span className="shrink-0 rounded-full bg-paper px-3.5 py-1.5 text-ink">Check now</span>
        </Link>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <section className="@container">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h2 className="font-semibold text-soft sm:text-lg">Spent {preset === "month" ? "this month" : preset === "last" ? "last month" : "this year"}</h2>
            <Tabs small label="Period" value={preset} onChange={setPreset} options={[["month", "Month"], ["last", "Last"], ["year", "Year"]]} />
          </div>
          <p className="num mt-2 leading-none font-extrabold tracking-tight [font-stretch:115%]" style={{ fontSize: `min(5.25rem, 17.5cqw, ${125 / money(spent(rows), me.currency, true).length}cqw)` }}><Roll value={spent(rows)} format={(n) => money(n, me.currency, true)} /></p>
          {before > 0 && Math.abs(gap) >= 100 && <p className={`mt-3.5 inline-flex items-center gap-1.5 rounded-full py-1 pr-3.5 pl-3 text-[0.9375rem] ${gap > 0 ? "bg-rose text-on-rose" : "bg-mint text-on-mint"}`}>{gap > 0 ? <TrendingUp size={17} aria-hidden /> : <TrendingDown size={17} aria-hidden />}<span><b className="num">{money(Math.abs(gap), me.currency, true)}</b> {gap > 0 ? "more" : "less"} than by this day last month</span></p>}
          <div className="mt-5 sm:mt-7">{rows.length ? <RunningTotal key={preset} points={points} until={until} before={preset === "month" ? trend(inRange(db.transactions, last, me.currency).rows, last, "day") : []} now={preset === "month" ? "This month" : preset === "last" ? "Last month" : "This year"} then="Last month" currency={me.currency} /> : <p className="text-soft">Nothing recorded in this period yet.</p>}</div>
          {(unpaid > 0 || otherCurrency > 0) && <p className="mt-3 text-soft">{unpaid > 0 && <>You still owe <b className="num text-ink">{money(unpaid, me.currency)}</b> on unpaid bills. </>}{otherCurrency > 0 && `${otherCurrency} in other currencies not counted.`}</p>}
        </section>

        <nav aria-label="Shortcuts" className="grid grid-cols-2 gap-3">
          <Link href="/add" className="on-field group row-span-2 flex min-h-44 flex-col justify-between rounded-3xl bg-field p-5 text-on-field transition-transform duration-200 hover:-translate-y-0.5 lg:col-span-2 lg:row-span-1 lg:min-h-52">
            <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-yellow text-on-yellow transition-transform duration-200 group-hover:-rotate-6"><ScanLine size={28} /></span>
            <span><b className="block text-xl leading-tight sm:text-2xl">Upload a bill</b><span className="text-field-soft">Photo or PDF</span></span>
          </Link>
          <Link href="/add?type=expense" className="flex min-h-20 flex-col justify-between gap-2 rounded-3xl bg-lilac p-4 text-on-lilac transition-transform duration-200 hover:-translate-y-0.5"><PenLine size={22} aria-hidden /><b className="leading-tight">Type an expense</b></Link>
          <Link href="/products/edit" className="flex min-h-20 flex-col justify-between gap-2 rounded-3xl bg-mint p-4 text-on-mint transition-transform duration-200 hover:-translate-y-0.5"><Refrigerator size={22} aria-hidden /><b className="leading-tight">Add a product</b></Link>
        </nav>
      </div>

      {fresh ? <FirstSteps className="mt-9" /> : due.length > 0 ? <section className="mt-9">
        <div className="mb-2 flex min-h-11 items-center justify-between gap-4">
          <h2 className="flex items-center gap-2.5 text-xl">Needs attention<span className="num grid h-7 min-w-7 place-items-center rounded-full bg-ink px-2 text-sm text-paper">{due.length}</span></h2>
          <Link className="link inline-flex min-h-11 items-center" href="/recurring">{due.length > 5 ? `See all ${due.length}` : "Recurring bills"}</Link>
        </div>
        <ul className="quiet-scroll -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 py-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] sm:overflow-visible sm:px-0">{due.slice(0, 5).map((r) => <li key={r.id} className="w-44 shrink-0 snap-start sm:w-auto"><ReminderCard r={r} currency={me.currency} /></li>)}</ul>
      </section> : <p className="mt-9 flex items-center gap-3 rounded-2xl bg-mint px-5 py-3.5 text-on-mint"><CheckCircle2 size={22} aria-hidden className="shrink-0" /><span><b>All clear.</b> Nothing is due and no warranty is about to end.</span></p>}

      {tiles.length > 0 && (
        <Section title="Where it went" action={<Link className="link" href="/reports">Reports</Link>}>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            {tiles.map((c, i) => {
              const [Icon, look] = categoryLook(c.id);
              const wide = i === 0 && tiles.length % 2 === 1;
              return (
                <li key={c.id} className={`flex flex-col justify-between gap-5 rounded-3xl p-4 sm:p-5 ${look} ${wide ? "col-span-2 min-h-36" : "min-h-32"} ${SPANS[tiles.length][i]}`}>
                  <span className="flex items-center justify-between"><Icon size={wide ? 28 : 22} aria-hidden /><span className="num font-semibold">{share(c.amount)}</span></span>
                  <span><b className={`num block leading-tight font-extrabold [overflow-wrap:anywhere] ${wide ? "text-3xl [font-stretch:112%]" : "text-xl"}`}>{money(c.amount, me.currency, true)}</b><span className="block leading-snug">{c.name}</span></span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {!fresh && <div className={`mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-9 ${recent.length ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:has-[>div:empty]:grid-cols-1" : ""}`}>
        {recent.length > 0 && <Section title="Latest records" action={<Link className="link" href="/transactions">See all</Link>}>
          <div className="rows">{recent.map((t) => <BillRow key={t.id} t={t} />)}</div>
        </Section>}
        <div className="space-y-9 empty:hidden">
          {later.length > 0 && <Section title="Coming up" action={<Link className="link" href="/recurring">Recurring bills</Link>}>
            <div className="rows">{later.map((r) => <ReminderRow key={r.id} r={r} currency={me.currency} />)}</div>
          </Section>}
          {db.products.length > 0 && <Section className="!mt-0" title="Things you own" action={<Link className="link" href="/products">Products</Link>}>
            <ul className="grid grid-cols-2 gap-3">{[...db.products].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.purchaseDate.localeCompare(a.purchaseDate)).slice(0, 4).map((p) => <li key={p.id}><Link className="group block" href={`/products/view?id=${p.id}`}><ProductPhoto product={p} className="aspect-[4/3] rounded-3xl" /><b className="mt-2 block truncate px-1 group-hover:underline">{p.name}</b>{p.price > 0 && <span className="num block px-1 text-soft">{money(p.price, currencyOf(db, p))}</span>}</Link></li>)}</ul>
            {guarded > 0 && <p className="mt-3 text-soft">{guarded} {guarded === 1 ? "warranty" : "warranties"} still running.</p>}
          </Section>}
          <FirstSteps />
        </div>
      </div>}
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
      <div aria-hidden className="mb-6 flex justify-center gap-2 overflow-hidden rounded-3xl bg-[#ece4ff] pt-7">{["refrigerators", "laptops", "furniture", "smartphones", "washing-machines"].map((k, i) => <ProductArt key={k} categoryId={k} className={`w-36 shrink-0 sm:w-1/4 ${i > 2 ? "hidden sm:block" : ""}`} />)}</div>
      <p className="max-w-[60ch] text-soft">No account needed. Everything you add stays in this browser, on this device.</p>
      <form className="panel mt-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-7" onSubmit={(e) => { e.preventDefault(); void start(false); }}>
        <Text label="Your name (optional)" autoComplete="given-name" value={name} onChange={setName} />
        <Pick label="Currency" value={currency} onChange={setCurrency} options={CURRENCY_CHOICES} />
        <div className="mt-2 flex flex-wrap gap-3 max-sm:flex-col sm:col-span-2">
          <Button look="main" type="submit" disabled={busy}>Start fresh</Button>
          <Button disabled={busy} onClick={() => start(true)}>Look around with sample records</Button>
        </div>
      </form>
      <p className="mt-9 text-soft">Moving from another device? <LinkButton look="text" href="/settings">Restore a backup</LinkButton></p>
    </Page>
  );
}
