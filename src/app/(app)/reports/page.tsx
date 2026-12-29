"use client";
import { useMemo, useState } from "react";
import { RankBars, TrendBars } from "@/components/charts";
import { ExportButtons } from "@/components/export-buttons";
import { CategoryPick, Empty, LinkButton, Page, Roll, Section, Tabs, Text } from "@/components/ui";
import { groupOf } from "@/lib/categories";
import { daysBetween, pretty } from "@/lib/dates";
import { money } from "@/lib/money";
import { byCategory, byMerchant, byMethod, careSpending, inRange, PRESETS, presetRange, spent, trend, type Bucket, type Preset } from "@/lib/reports";
import { newestFirst } from "@/lib/search";
import { allCategories, settingsOf, useDB } from "@/lib/store";

export default function Reports() {
  const db = useDB();
  const { currency } = settingsOf(db);
  const [preset, setPreset] = useState<Preset>("quarter");
  const [custom, setCustom] = useState(() => presetRange("month"));
  const [bucket, setBucket] = useState<Bucket | "">("");
  const [cat, setCat] = useState("");
  const range = preset === "custom" ? custom : presetRange(preset);

  const data = useMemo(() => {
    const cats = allCategories(db);
    const base = inRange(db.transactions, range, currency);
    const rows = base.rows.filter((t) => !cat || t.categoryId === cat || groupOf(cats, t.categoryId).id === cat).sort(newestFirst);
    return { rows, other: base.otherCurrency, cats: byCategory(rows, db.items, cats), merchants: byMerchant(rows), methods: byMethod(rows), care: careSpending(db, rows), purchases: rows.filter((t) => t.type === "purchase") };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- range is rebuilt each render; its two dates are what matter
  }, [db, range.from, range.to, currency, cat]);

  if (!db.transactions.length) return <Page title="Reports"><Empty title="Nothing to report yet" action={<LinkButton look="main" href="/add">Add a record</LinkButton>}>Once you have a few records, this shows where the money went by category, shop and month.</Empty></Page>;

  const span = preset === "all" ? 999 : daysBetween(range.from, range.to);
  const best: Bucket = span <= 45 ? "day" : span <= 130 ? "week" : "month";
  const m = (n: number) => money(n, currency);
  const { rows } = data;
  const by = bucket || best;
  const points = trend(rows, range, by);
  const back = rows.filter((t) => t.type === "refund" || t.type === "credit").reduce((a, t) => a + t.total, 0);

  return (
    <Page title="Reports">
      <Tabs label="Period" value={preset} onChange={(p) => { setPreset(p); setBucket(""); }} options={Object.entries(PRESETS) as [Preset, string][]} />
      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        {preset === "custom" && <><Text label="From" type="date" value={custom.from} max={custom.to} onChange={(from) => from && setCustom({ from, to: custom.to < from ? from : custom.to })} /><Text label="To" type="date" value={custom.to} min={custom.from} onChange={(to) => to && setCustom({ from: custom.from > to ? to : custom.from, to })} /></>}
        <CategoryPick any="All categories" wrap="col-span-2 md:col-span-1" value={cat} onChange={setCat} />
      </div>

      {!rows.length ? <div className="mt-8"><Empty title="No records in this period">Pick a wider period, or another category.</Empty></div> : <>
        <div className="panel mt-6 p-5 sm:p-7">
        <p className="num text-[2.5rem] leading-none font-extrabold tracking-tight [font-stretch:115%]"><Roll value={spent(rows)} format={(n) => m(Math.round(n))} /></p>
        <p className="mt-2 text-soft">{preset === "all" ? "All records" : `${pretty(range.from)} to ${pretty(range.to)}`}, {rows.length} records{back > 0 && `, after ${m(back)} in refunds and credits`}{data.other > 0 && `. ${data.other} in other currencies not counted`}.</p>

        <Section className="!mt-7" title="Over time" action={<Tabs small label="Group by" value={by} onChange={setBucket} options={([["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]] as [Bucket, string][]).filter(([v]) => v !== "day" || span <= 95)} />}>
          <TrendBars points={points} currency={currency} />
          <details className="mt-2"><summary className="flex min-h-11 items-center font-semibold text-blue">Show as a table</summary>
            <div className="max-h-80 overflow-auto"><table className="num w-full max-w-md"><thead><tr className="text-left"><th className="py-1.5">Period</th><th className="text-right">Spent</th></tr></thead><tbody>{points.map((p) => <tr key={p.key} className="border-t border-line"><td className="py-1.5">{p.long}</td><td className="text-right">{m(p.amount)}</td></tr>)}</tbody></table></div>
          </details>
        </Section>
        </div>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 md:grid-cols-2">
          <Section card title="By category"><RankBars badges slices={data.cats} currency={currency} /></Section>
          <Section card className="!mt-0" title="By merchant"><RankBars slices={data.merchants} currency={currency} /></Section>
          <Section card className="!mt-0" title="By payment method"><RankBars slices={data.methods} currency={currency} /></Section>
          <Section card className="!mt-0" title="Purchases and upkeep">
            <dl className="rows num">{([["Purchases", spent(data.purchases)], ["Repairs", data.care.repairs], ["Servicing", data.care.maintenance], ["Recurring bills", spent(rows.filter((t) => t.recurringId))]] as const).map(([l, v]) => <div key={l} className="flex justify-between py-2.5"><dt>{l}</dt><dd className="font-semibold">{m(v)}</dd></div>)}</dl>
            <p className="mt-2 text-sm text-soft">These overlap with the categories, so they are not added together.</p>
          </Section>
        </div>
        <div className="mt-8"><ExportButtons rows={rows} range={range} title="Spending report" /></div>
      </>}
    </Page>
  );
}
