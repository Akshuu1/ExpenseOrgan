"use client";
import Link from "next/link";
import { CalendarClock, FileWarning, ShieldCheck, Wrench } from "lucide-react";
import { categoryName } from "@/lib/categories";
import { daysBetween, pretty, relative, today } from "@/lib/dates";
import { money } from "@/lib/money";
import type { Reminder, WarrantyStatus } from "@/lib/reminders";
import { owed } from "@/lib/reports";
import { allCategories, useDB } from "@/lib/store";
import type { Transaction } from "@/lib/types";
import { CategoryBadge } from "./category-badge";
import { Tag } from "./ui";

export function BillRow({ t }: { t: Transaction }) {
  const cats = allCategories(useDB());
  const back = t.type === "refund" || t.type === "credit";
  const late = owed(t) > 0 && t.dueDate && t.dueDate < today();
  return (
    <Link href={`/transactions/view?id=${t.id}`} className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-wash">
      <CategoryBadge id={t.categoryId} />
      <span className="min-w-0">
        <b className="block truncate font-semibold">{t.title}</b>
        <span className="block truncate text-[0.9375rem] text-soft">{pretty(t.date)}, {t.merchant && t.merchant !== t.title ? `${t.merchant}, ` : ""}{categoryName(cats, t.categoryId)}</span>
      </span>
      <span className="text-right">
        <b className={`num block font-semibold ${back ? "text-green" : ""}`}>{back ? "+" : ""}{money(t.total, t.currency)}</b>
        {back ? <span className="text-sm text-soft">{t.type === "refund" ? "Refund" : "Credit"}</span> : owed(t) > 0 && <Tag tone={late ? "red" : "yellow"}>{late ? "Overdue" : t.payStatus === "partial" ? "Partly paid" : "Unpaid"}</Tag>}
      </span>
    </Link>
  );
}

const ICON = { recurring: CalendarClock, bill: FileWarning, warranty: ShieldCheck, maintenance: Wrench };
export function ReminderRow({ r, currency }: { r: Reminder; currency: string }) {
  const Icon = ICON[r.kind];
  const late = daysBetween(today(), r.date) < 0;
  return (
    <Link href={r.href} className="flex min-h-16 items-center gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-wash">
      <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl ${late && r.kind !== "warranty" ? "bg-rose text-red dark:text-on-rose" : "bg-sun text-on-sun"}`}><Icon size={20} /></span>
      <span className="min-w-0 flex-1">
        <b className="block truncate font-semibold">{r.title}</b>
        <span className="block text-[0.9375rem] text-soft">{r.detail} {relative(r.date)}{late && r.kind !== "warranty" ? ", overdue" : ""}</span>
      </span>
      {r.amount > 0 && <b className="num font-semibold">{money(r.amount, r.currency ?? currency)}</b>}
    </Link>
  );
}

/** The same reminder as a card, for the row on Home that swipes on a phone. */
export function ReminderCard({ r, currency }: { r: Reminder; currency: string }) {
  const Icon = ICON[r.kind];
  const late = daysBetween(today(), r.date) < 0 && r.kind !== "warranty";
  return (
    <Link href={r.href} className={`flex h-full min-h-36 flex-col rounded-3xl p-4 transition-transform duration-200 hover:-translate-y-0.5 ${late ? "bg-rose text-on-rose" : "bg-sun text-on-sun"}`}>
      <span className="flex items-center justify-between gap-2"><Icon size={22} aria-hidden />{r.amount > 0 && <b className="num text-lg">{money(r.amount, r.currency ?? currency)}</b>}</span>
      <b className="mt-auto line-clamp-2 pt-3 leading-snug">{r.title}</b>
      <span className="text-[0.9375rem]">{r.detail} {relative(r.date)}{late ? ", overdue" : ""}</span>
    </Link>
  );
}

export const WARRANTY_TAG: Record<WarrantyStatus, ["green" | "yellow" | "plain" | "pink", string]> = {
  active: ["green", "Active"], expiring: ["yellow", "Ending soon"], expired: ["plain", "Expired"], claim: ["pink", "Claim pending"],
};
