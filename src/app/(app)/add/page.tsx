"use client";
import { Camera, FileSpreadsheet, FileUp, PenLine, Refrigerator, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RecordForm } from "@/components/record-form";
import { cx, Notice, Page } from "@/components/ui";
import { blankTransaction } from "@/lib/import";
import { ACCEPT, takeIn } from "@/lib/intake";
import { settingsOf, useDB } from "@/lib/store";

export default function Add() {
  const q = useSearchParams();
  const db = useDB();
  const type = q.get("type");
  const rec = db.recurring.find((r) => r.id === q.get("recurring"));
  if (!type && !rec) return <Choose shared={q.has("shared")} />;
  const purchase = type === "purchase";
  const initial = {
    ...blankTransaction(settingsOf(db).currency),
    type: purchase ? "purchase" as const : "expense" as const,
    ...(rec && { title: rec.title, merchant: rec.merchant, categoryId: rec.categoryId, total: rec.amount, recurringId: rec.id }),
  };
  return (
    <Page narrow title={rec ? `Record ${rec.title}` : purchase ? "Add a purchase" : "Add an expense"}>
      {rec && <p className="-mt-3 mb-5 text-soft">Filled in from the recurring bill. Change the amount to what you actually paid.</p>}
      <RecordForm key={rec?.id ?? type} initial={initial} isNew />
    </Page>
  );
}

const OTHER = [
  ["/add?type=expense", "Expense", "Rent, fuel, dinner. No bill needed.", PenLine],
  ["/add?type=purchase", "Purchase", "Type in what you bought.", ShoppingBag],
  ["/products/edit", "Product", "Something you own, with its warranty.", Refrigerator],
  ["/import", "Spreadsheet", "Bring in a CSV or Excel file.", FileSpreadsheet],
] as const;

function Choose({ shared }: { shared: boolean }) {
  const router = useRouter();
  const [job, setJob] = useState<{ name: string; message: string; fraction?: number } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const busy = useRef(false);

  const take = useCallback(async (files: File[]) => {
    if (busy.current || !files.length) return;
    busy.current = true;
    setProblems([]);
    let first = "";
    const wrong: string[] = [];
    for (const [i, f] of files.entries()) {
      const name = files.length > 1 ? `${f.name} (${i + 1} of ${files.length})` : f.name;
      setJob({ name, message: "Opening" });
      try {
        const r = await takeIn(f, (message, fraction) => setJob({ name, message, fraction }));
        first ||= r.docId;
      } catch (e) {
        wrong.push(e instanceof Error ? e.message : `${f.name} could not be saved.`);
      }
    }
    busy.current = false;
    setJob(null);
    setProblems(wrong);
    if (first && !wrong.length) router.push(`/review?doc=${first}`);
  }, [router]);

  useEffect(() => {
    if (!shared || !("caches" in window)) return;
    void (async () => {
      const inbox = await caches.open("ownly-inbox");
      const files: File[] = [];
      for (const req of await inbox.keys()) {
        const res = (await inbox.match(req))!;
        const type = res.headers.get("content-type") ?? "";
        files.push(new File([await res.blob()], decodeURIComponent(res.headers.get("x-name") ?? "Shared bill"), { type }));
        await inbox.delete(req);
      }
      await take(files);
    })();
  }, [shared, take]);

  return (
    <Page narrow title="Add a record">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}
        className={cx("on-field rounded-2xl bg-field px-6 py-9 text-on-field transition-shadow sm:px-10 sm:py-12", over && "ring-4 ring-yellow ring-offset-4 ring-offset-paper")}
      >
        {job ? (
          <div role="status" aria-live="polite" className="min-h-40">
            <p className="text-2xl font-bold [font-stretch:112%]">{job.message}</p>
            <p className="mt-1 truncate text-field-soft">{job.name}</p>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-[rgb(255_255_255/0.25)]"><div className={cx("h-full origin-left rounded-full bg-yellow transition-transform", job.fraction === undefined && "animate-pulse")} style={{ transform: `scaleX(${job.fraction ?? 0.08})` }} /></div>
            <p className="mt-4 text-field-soft">Reading happens on this device. The bill is not uploaded.</p>
          </div>
        ) : (
          <div className="min-h-40">
            <h2 className="text-[1.75rem]">Upload a bill</h2>
            <p className="mt-2 max-w-[48ch] text-field-soft">A PDF or a clear photo of the whole bill. We read it, then you check it before anything is saved.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <label className="btn cursor-pointer bg-yellow text-on-yellow focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-on-field hover:bg-on-field hover:text-field">
                <FileUp size={20} aria-hidden />Choose files
                <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />
              </label>
              <label className="btn cursor-pointer border border-current focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-on-field sm:hidden">
                <Camera size={20} aria-hidden />Take a photo
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />
              </label>
            </div>
          </div>
        )}
      </div>
      {problems.length > 0 && <div className="mt-4"><Notice tone="red"><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice></div>}

      <h2 className="mt-9 mb-1 text-xl">Or add it yourself</h2>
      <ul className="rows">
        {OTHER.map(([href, title, note, Icon]) => (
          <li key={href}><Link href={href} className="flex min-h-16 items-center gap-4 rounded-lg px-2 py-2 hover:bg-wash"><Icon size={24} className="shrink-0 text-blue" aria-hidden /><span><b className="block">{title}</b><span className="text-soft">{note}</span></span></Link></li>
        ))}
      </ul>
    </Page>
  );
}
