"use client";
import { useState } from "react";
import { money } from "@/lib/money";
import type { Point, Slice } from "@/lib/reports";
import { CategoryBadge } from "./category-badge";
import { cx } from "./ui";

/** Spending over time. Hover, tap or arrow through the bars to read exact amounts. */
export function TrendBars({ points, currency, onField }: { points: Point[]; currency: string; onField?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.amount));
  const every = Math.ceil(points.length / 8);
  const shown = at === null ? null : points[at];
  return (
    <figure>
      <figcaption className={cx("num min-h-6", onField ? "text-field-soft" : "text-soft")} aria-live="polite">
        {shown ? <><b className={onField ? "text-on-field" : "text-ink"}>{money(shown.amount, currency)}</b> {shown.long}</> : `Highest: ${money(Math.max(0, ...points.map((p) => p.amount)), currency)}`}
      </figcaption>
      <div className="mt-2 flex h-36 items-stretch gap-[2px]" onPointerLeave={() => setAt(null)}>
        {points.map((p, i) => (
          <button key={p.key} type="button" tabIndex={i === (at ?? 0) ? 0 : -1} aria-label={`${p.long}: ${money(p.amount, currency)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}
            onKeyDown={(e) => {
              const to = e.key === "ArrowRight" ? e.currentTarget.nextElementSibling : e.key === "ArrowLeft" ? e.currentTarget.previousElementSibling : null;
              if (to instanceof HTMLElement) { e.preventDefault(); to.focus(); }
            }}
            className="flex min-w-0 flex-1 items-end justify-center">
            <span className={cx("grow-y block w-full max-w-10 rounded-t-[4px] transition-colors", p.amount <= 0 ? (onField ? "bg-[rgb(255_255_255/0.25)]" : "bg-line") : i === at ? "bg-yellow outline-1 outline-current" : onField ? "bg-on-field" : "bg-blue")} style={{ height: p.amount > 0 ? `max(4px, ${(p.amount / max) * 100}%)` : "2px", animationDelay: `${Math.min(i * 12, 350)}ms` }} />
          </button>
        ))}
      </div>
      <div className={cx("mt-1.5 flex gap-[2px] text-sm", onField ? "text-field-soft" : "text-soft")} aria-hidden>
        {points.map((p, i) => <span key={p.key} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 ? p.label : ""}</span>)}
      </div>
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
