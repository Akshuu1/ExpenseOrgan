"use client";
import { Check, say, Section, Tag, useBusy } from "@/components/ui";
import { commit, settingsOf, useDB } from "@/lib/store";
import { filedByHand, lessonsOf, REPORT } from "@/lib/training";

const percent = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function Score({ label, right, of, strong }: { label: string; right: number; of: number; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3"><span>{label}</span><span className="num"><b>{percent(right, of)}%</b> <span className="text-soft">{right} of {of}</span></span></div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-wash" aria-hidden><div className={`h-full rounded-full ${strong ? "bg-blue" : "bg-edge"}`} style={{ width: `${percent(right, of)}%` }} /></div>
    </div>
  );
}

/** What the models have picked up from this person's bills, and how well they do. */
export function Learning() {
  const db = useDB();
  const me = settingsOf(db);
  const [busy, run] = useBusy();
  const on = me.learning !== false;
  const x = lessonsOf(db);
  const names = filedByHand(db).length;
  const toggle = (learning: boolean) => { if (!busy) void run(async () => { await commit([{ table: "settings", put: { ...me, onboarded: true, learning } }]); say(learning ? "Learning from your bills is on" : "Learning from your bills is off"); }); };
  return (
    <Section card title="What the reader has learned">
      <p className="max-w-[62ch]">Each bill you save teaches the reader which amount was the total. Each category you pick teaches it where similar things go. This happens on your device, and your bills never leave it.</p>
      <div className="mt-4"><Check label="Learn from my bills and corrections" checked={on} onChange={toggle} /></div>
      {on && (
        <>
          <dl className="mt-5 grid grid-cols-3 gap-3">
            {([["Bills learned from", x.bills], ["Totals you put right", x.corrected], ["Items you filed", names]] as const).map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse justify-end rounded-xl bg-sky p-4 text-on-sky"><dt className="text-sm">{k}</dt><dd className="num text-3xl font-bold">{v}</dd></div>
            ))}
          </dl>
          {x.bills > 0 && x.checked === 0 && <p className="mt-5 text-sm text-soft">Save one more bill to see how much it has learned.</p>}
          {x.checked > 0 && (
            <div className="mt-6 grid gap-4">
              <h3 className="font-bold">Totals found on your bills</h3>
              <Score label="Before learning" right={x.before} of={x.checked} />
              <Score label="After learning" right={x.after} of={x.checked} strong />
              <p className="text-sm text-soft">
                {x.used
                  ? `Each bill was checked with a model that learned only from the others. Safety check passed: on ${x.exam.of} other bills it gets ${x.exam.after} right (${x.exam.before} before), with no new wrong amounts.`
                  : "What it learned did not pass the safety check, so the original model is still in use."}
              </p>
              {x.used && x.newClues.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-soft">Words it now trusts more</span>{x.newClues.map((c) => <Tag key={c}>{c}</Tag>)}</div>}
            </div>
          )}
        </>
      )}
      <div className="mt-6 grid gap-4">
        <h3 className="font-bold">Test on {REPORT.test.receipts} bills from shops it had never seen</h3>
        <Score label="Written rules alone" right={REPORT.test.rules} of={REPORT.test.receipts} />
        <Score label="Rules and trained model" right={REPORT.test.together} of={REPORT.test.receipts} strong />
        <p className="text-sm text-soft">Trained on {REPORT.train.receipts} bills in {REPORT.languages} languages. {REPORT.photos.receipts} of the test bills were photos of real receipts, and it got {REPORT.photos.together} of those right. The rest were made by a computer. Handwritten bills will do worse.</p>
      </div>
    </Section>
  );
}
