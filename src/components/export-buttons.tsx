"use client";
import { Download } from "lucide-react";
import { today } from "@/lib/dates";
import { toCsv, toPdf, toXlsx } from "@/lib/export";
import { download } from "@/lib/files";
import type { Range } from "@/lib/reports";
import { useDB } from "@/lib/store";
import type { Transaction } from "@/lib/types";
import { Button, useBusy } from "./ui";

export function ExportButtons({ rows, range, title }: { rows: Transaction[]; range: Range; title: string }) {
  const db = useDB();
  const [busy, run] = useBusy();
  const name = `${title.toLowerCase().replace(/\W+/g, "-")}-${today()}`;
  const make = { PDF: () => toPdf(db, rows, range, title), Excel: () => toXlsx(db, rows), CSV: async () => toCsv(db, rows) };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 font-semibold">Export {rows.length === 1 ? "this record" : `these ${rows.length} records`}</span>
      {(["PDF", "Excel", "CSV"] as const).map((k) => <Button key={k} disabled={busy || !rows.length} onClick={() => run(async () => download(await make[k](), `${name}.${k === "Excel" ? "xlsx" : k.toLowerCase()}`))}><Download size={18} aria-hidden />{k}</Button>)}
    </div>
  );
}
