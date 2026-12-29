"use client";
import { useState } from "react";
import { money } from "@/lib/money";
import type { Point, Slice } from "@/lib/reports";
import { CategoryBadge } from "./category-badge";
import { cx } from "./ui";

/** Spending over time. Hover, tap or arrow through the bars to read exact amounts. */
export function TrendBars({ points, currency }: { points: Point[]; currency: string }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.amount));
  const every = Math.ceil(points.length / 8);
  const shown = at === null ? null : points[at];
  return (
    <figure>
      <figcaption className="num min-h-6 text-soft" aria-live="polite">
        {shown ? <><b className="text-ink">{money(shown.amount, currency)}</b> {shown.long}</> : `Highest: ${money(Math.max(0, ...points.map((p) => p.amount)), currency)}`}
      </figcaption>
      <div className="mt-2 flex h-36 items-stretch gap-[2px]" onPointerLeave={() => setAt(null)}>
        {points.map((p, i) => (
          <button key={p.key} type="button" tabIndex={i === (at ?? 0) ? 0 : -1} aria-label={`${p.long}: ${money(p.amount, currency)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}
            onKeyDown={(e) => {
              const to = e.key === "ArrowRight" ? e.currentTarget.nextElementSibling : e.key === "ArrowLeft" ? e.currentTarget.previousElementSibling : null;
              if (to instanceof HTMLElement) { e.preventDefault(); to.focus(); }
            }}
            className="flex min-w-0 flex-1 items-end justify-center">
            <span className={cx("grow-y block w-full max-w-10 rounded-t-[4px] transition-colors", p.amount <= 0 ? "bg-line" : i === at ? "bg-yellow outline-1 outline-current" : "bg-blue")} style={{ height: p.amount > 0 ? `max(4px, ${(p.amount / max) * 100}%)` : "2px", animationDelay: `${Math.min(i * 12, 350)}ms` }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[2px] text-sm text-soft" aria-hidden>
        {points.map((p, i) => <span key={p.key} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 ? p.label : ""}</span>)}
      </div>
    </figure>
  );
}

/** The total building up through the period, with the period before it as a dashed line. Drag, hover or use the arrow keys to read a day. */
export function RunningTotal({ points, until, before, now, then, currency }: { points: Point[]; until: number; before: Point[]; now: string; then: string; currency: string }) {
  const [at, setAt] = useState<number | null>(null);
  const add = (list: Point[]) => { let sum = 0; return list.map((p) => (sum += p.amount)); };
  const mine = add(points.slice(0, until)), old = add(before);
  const slots = Math.max(points.length, before.length, 2);
  const top = Math.max(1, ...mine, ...old) * 1.06, low = Math.min(0, ...mine, ...old);
  const x = (i: number) => (i / (slots - 1)) * 100, y = (v: number) => 100 - ((v - low) / (top - low)) * 100;
  const line = (list: number[]) => list.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  const end = mine.length - 1;
  const i = Math.min(at ?? end, end);
  if (end < 0) return null;
  const say = `${money(mine[i], currency)} by ${points[i].long}${old.length ? `, ${money(old[Math.min(i, old.length - 1)], currency)} ${then.toLowerCase()}` : ""}`;
  const every = Math.ceil(points.length / 6);
  return (
    <figure>
      <div role="slider" tabIndex={0} aria-label="Total so far, by day" aria-valuemin={0} aria-valuemax={end} aria-valuenow={i} aria-valuetext={say}
        className="relative h-32 touch-pan-y rounded-lg sm:h-56"
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(end, Math.round(((e.clientX - r.left) / r.width) * (slots - 1))))); }}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => { const to = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: end }[e.key]; if (to !== undefined) { e.preventDefault(); setAt(Math.max(0, Math.min(end, to))); } }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="wipe absolute inset-0 size-full overflow-visible" aria-hidden>
          <path d={`${line(mine)}L${x(end)} ${y(low)}L0 ${y(low)}Z`} className="fill-blue opacity-10" />
          <path d={`M0 ${y(low)}H100`} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {old.length > 1 && <path d={line(old)} fill="none" className="stroke-edge" strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          <path d={line(mine)} fill="none" className="stroke-blue" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-edge" style={{ left: `${x(i)}%` }} />}
        <span aria-hidden className="absolute size-3.5 -translate-1/2 rounded-full border-[3px] border-canvas bg-blue outline-2 outline-blue" style={{ left: `${x(i)}%`, top: `${y(mine[i])}%` }} />
      </div>
      <div className="relative mt-2 h-5 text-sm text-soft" aria-hidden>
        {points.map((p, n) => (n % every === 0 ? <span key={p.key} className={cx("absolute", n === points.length - 1 ? "-translate-x-full" : n > 0 && "-translate-x-1/2")} style={{ left: `${x(n)}%` }}>{p.label}</span> : null))}
      </div>
      <figcaption className="num mt-3 flex min-h-6 flex-wrap gap-x-5 gap-y-1 text-[0.9375rem] text-soft">
        <span className="flex items-center gap-2"><span aria-hidden className="h-[3px] w-5 rounded-full bg-blue" />{at === null ? now : points[i].long} <b className="text-ink">{money(mine[i], currency, true)}</b></span>
        {old.length > 1 && <span className="flex items-center gap-2"><span aria-hidden className="w-5 border-t-2 border-dashed border-edge" />{then}, same day <b className="text-ink">{money(old[Math.min(i, old.length - 1)], currency, true)}</b></span>}
      </figcaption>
    </figure>
  );
}

/** Ranked bars. One colour: length carries the size, the label carries the identity. */
export function RankBars({ slices, currency, limit = 8, badges }: { slices: Slice[]; currency: string; limit?: number; badges?: boolean }) {
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...slices.map((s) => s.amount));
  const total = slices.reduce((a, s) => a + Math.max(0, s.amount), 0);
  const list = all ? slices : slices.slice(0, limit);
  return (
    <>
      <ul className="space-y-3.5">
        {list.map((s) => (
          <li key={s.id} className="flex items-center gap-3">
            {badges && <CategoryBadge id={s.id} />}
            <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">{s.name}</span>
              <span className="num shrink-0">{money(s.amount, currency)} {total > 0 && s.amount > 0 && <span className="text-soft">{s.amount / total < 0.01 ? "<1" : Math.round((s.amount / total) * 100)}%</span>}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-wash"><div className="grow-x h-full rounded-full bg-blue" style={{ width: s.amount > 0 ? `max(3px, ${(s.amount / max) * 100}%)` : 0 }} /></div>
            </div>
          </li>
        ))}
      </ul>
      {slices.length > limit && <button type="button" className="btn btn-text mt-2 -ml-2" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${slices.length}`}</button>}
    </>
  );
}
