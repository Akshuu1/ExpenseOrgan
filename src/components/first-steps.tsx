"use client";
import { CalendarClock, ChevronRight, Refrigerator, ScanLine, Smartphone, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { commit, settingsOf, useDB } from "@/lib/store";
import { useInstall } from "./install";
import { cx, say } from "./ui";

/** What a new person has not tried yet. Each step leaves the list once it is done, and the list goes with the last one. */
export function FirstSteps({ className }: { className?: string }) {
  const db = useDB();
  const { way, start, guide } = useInstall();
  const me = settingsOf(db);
  const fresh = !db.transactions.length && !db.products.length && !db.recurring.length;
  const steps: [LucideIcon, string, string, string, string][] = [];
  if (!db.transactions.length) steps.push([ScanLine, "bg-sun text-on-sun", "Add your first bill", "Take a photo. The shop, date and total fill in for you to check.", "/add"]);
  if (!db.products.length) steps.push([Refrigerator, "bg-mint text-on-mint", "Add something you own", "Keep a fridge, phone or bike with its warranty and repairs.", "/products/edit"]);
  if (!db.recurring.length) steps.push([CalendarClock, "bg-lilac text-on-lilac", "Add rent or a subscription", "See it here before it is due.", "/recurring"]);
  if (!fresh && (me.stepsHidden || !steps.length)) return null;

  const row = "group flex min-h-20 w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-wash sm:px-5";
  const inside = (Icon: LucideIcon, look: string, title: string, note: string) => <>
    <span aria-hidden className={cx("grid size-12 shrink-0 place-items-center rounded-2xl transition-transform duration-200 group-hover:-rotate-6", look)}><Icon size={24} /></span>
    <span className="min-w-0 flex-1"><b className="block leading-snug">{title}</b><span className="block leading-snug text-soft">{note}</span></span>
    <ChevronRight size={20} aria-hidden className="shrink-0 text-soft" />
  </>;
  return (
    <section className={className}>
      <div className="mb-3 flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-xl">{fresh ? "Start here" : "Try next"}</h2>
        {!fresh && <button type="button" className="link inline-flex min-h-11 items-center" onClick={async () => say("List hidden", await commit([{ table: "settings", put: { ...me, stepsHidden: true } }]))}>Hide</button>}
      </div>
      <ul className="rows">
        {steps.map(([Icon, look, title, note, href]) => <li key={href}><Link href={href} className={row}>{inside(Icon, look, title, note)}</Link></li>)}
        {way !== "installed" && <li><button type="button" className={row} onClick={start}>{inside(Smartphone, "bg-sky text-on-sky", `Put ${BRAND} on your phone`, "Opens like any other app, even without internet.")}</button></li>}
      </ul>
      {guide}
    </section>
  );
}
