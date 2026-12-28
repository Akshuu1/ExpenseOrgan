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
import { Tag } from "./ui";

export function BillRow({ t }: { t: Transaction }) {
  const cats = allCategories(useDB());
  const back = t.type === "refund" || t.type === "credit";
  const late = owed(t) > 0 && t.dueDate && t.dueDate < today();
  return (
    <Link href={`/transactions/view?id=${t.id}`} className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg px-2 py-2.5 hover:bg-wash sm:grid-cols-[4.5rem_minmax(0,1fr)_auto]">
      <span className="hidden text-soft sm:block">{pretty(t.date)}</span>
      <span className="min-w-0">
        <b className="block truncate font-semibold">{t.title}</b>
        <span className="block truncate text-[0.9375rem] text-soft"><span className="sm:hidden">{pretty(t.date)}, </span>{t.merchant && t.merchant !== t.title ? `${t.merchant}, ` : ""}{categoryName(cats, t.categoryId)}</span>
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
    <Link href={r.href} className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-[rgb(0_0_0/0.06)]">
      <Icon size={22} className="shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <b className="block truncate font-semibold">{r.title}</b>
        <span className="block text-[0.9375rem]">{r.detail} {relative(r.date)}{late && r.kind !== "warranty" ? ", overdue" : ""}</span>
      </span>
      {r.amount > 0 && <b className="num font-semibold">{money(r.amount, currency)}</b>}
    </Link>
  );
}

export const WARRANTY_TAG: Record<WarrantyStatus, ["green" | "yellow" | "plain" | "pink", string]> = {
  active: ["green", "Active"], expiring: ["yellow", "Ending soon"], expired: ["plain", "Expired"], claim: ["pink", "Claim pending"],
};
