"use client";
import { Camera, FileSpreadsheet, FileUp, PenLine, Refrigerator, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RecordForm } from "@/components/record-form";
import { cx, Notice, Page } from "@/components/ui";
import { blankTransaction } from "@/lib/import";
import { ACCEPT, takeIn } from "@/lib/intake";
import { warmUp } from "@/lib/paddle";
import { reason, settingsOf, useDB } from "@/lib/store";

export default function Add() {
  const q = useSearchParams();
  const db = useDB();
  const type = q.get("type");
  const rec = db.recurring.find((r) => r.id === q.get("recurring"));
  if (!type && !rec) return <Choose />;
  const purchase = type === "purchase";
  const initial = {
    ...blankTransaction(settingsOf(db).currency),
    type: purchase ? "purchase" as const : "expense" as const,
    ...(rec && { title: rec.title, merchant: rec.merchant, categoryId: rec.categoryId, total: rec.amount, ...(rec.currency && { currency: rec.currency }), recurringId: rec.id }),
  };
  return (
    <Page narrow title={rec ? `Record ${rec.title}` : purchase ? "Add a purchase" : "Add an expense"}>
      {rec && <p className="-mt-3 mb-5 text-soft">Filled in from the recurring bill. Change the amount to what you actually paid.</p>}
      <RecordForm key={rec?.id ?? type} initial={initial} isNew />
    </Page>
  );
}

const OTHER = [
  ["/add?type=expense", "Expense", "Rent, fuel, dinner. No bill needed.", PenLine, "bg-sun text-on-sun"],
  ["/add?type=purchase", "Purchase", "Type in what you bought.", ShoppingBag, "bg-rose text-on-rose"],
  ["/products/edit", "Product", "Something you own, with its warranty.", Refrigerator, "bg-sky text-on-sky"],
  ["/import", "Spreadsheet", "Bring in a CSV or Excel file.", FileSpreadsheet, "bg-mint text-on-mint"],
] as const;

/** The bill being read, with a scan line passing over it. */
function Scanning({ src }: { src: string }) {
  return (
    <div aria-hidden className="relative h-44 w-32 shrink-0 -rotate-3 overflow-hidden rounded-md bg-[#fff] sm:h-56 sm:w-40">
      {src
        // eslint-disable-next-line @next/next/no-img-element -- a private local file
        ? <img src={src} alt="" className="size-full object-cover object-top" />
        : <Lines />}
      <div className="scan absolute inset-x-0 h-1 bg-yellow shadow-[0_-14px_22px_6px_rgb(255_229_92/0.55)]" />
    </div>
  );
}
const Lines = () => <div className="space-y-3 p-4">{[70, 45, 100, 100, 85, 100, 60].map((w, i) => <div key={i} className="h-2 rounded-full bg-[#ced4ff]" style={{ width: `${w}%` }} />)}</div>;
/** Three blank copies waiting for a bill. */
const Stack = () => (
  <div aria-hidden className="absolute top-1/2 right-0 hidden h-48 w-44 -translate-y-1/2 sm:block">
    <div className="absolute inset-0 translate-x-3 rotate-12 rounded-md bg-yellow" /><div className="absolute inset-0 rotate-3 rounded-md bg-[#ffcfe0]" /><div className="absolute inset-0 -translate-x-2 -rotate-6 rounded-md bg-[#fff]"><Lines /></div>
  </div>
);

function Choose() {
  const router = useRouter();
  const [job, setJob] = useState<{ name: string; message: string; fraction?: number; preview: string } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const busy = useRef(false);
  // The reader takes a while to start. By the time a photo is taken, it is ready.
  useEffect(() => { void warmUp(); }, []);

  const take = useCallback(async (files: File[], stored?: (f: File) => Promise<unknown>) => {
    if (busy.current || !files.length) return;
    busy.current = true;
    setProblems([]);
    let first = "";
    const wrong: string[] = [];
    for (const [i, f] of files.entries()) {
      const name = files.length > 1 ? `${f.name} (${i + 1} of ${files.length})` : f.name;
      const preview = f.type.startsWith("image/") ? URL.createObjectURL(f) : "";
      setJob({ name, preview, message: "Opening" });
      try {
        const r = await takeIn(f, (message, fraction) => setJob({ name, preview, message, fraction }));
        first ||= r.docId;
        await stored?.(f);
      } catch (e) {
        wrong.push(e instanceof DOMException ? reason(e) : e instanceof Error ? e.message : `${f.name} could not be saved.`);
        if (!(e instanceof DOMException)) await stored?.(f); // not a bill we can keep, so do not offer it again
      }
      if (preview) URL.revokeObjectURL(preview);
    }
    busy.current = false;
    setJob(null);
    setProblems(wrong);
    if (first && !wrong.length) router.push(`/review?doc=${first}`);
  }, [router]);

  // Bills shared from another app wait in this cache. Looked at on every visit, so one that was interrupted is not lost.
  useEffect(() => {
    if (!("caches" in window)) return;
    (async () => {
      const inbox = await caches.open("ownly-inbox");
      const files = new Map<File, Request>();
      for (const req of await inbox.keys()) {
        const res = (await inbox.match(req))!;
        const type = res.headers.get("content-type") ?? "";
        files.set(new File([await res.blob()], decodeURIComponent(res.headers.get("x-name") ?? "Shared bill"), { type }), req);
      }
      await take([...files.keys()], (f) => inbox.delete(files.get(f)!)); // each leaves the inbox only once it is saved
    })().catch(() => {});
  }, [take]);

  return (
    <Page narrow title="Add a record">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}
        className={cx("on-field rounded-3xl bg-field bg-linear-to-br from-[#2b3fe6] to-[#1b29b0] px-6 py-9 text-on-field shadow-[0_24px_40px_-28px_#2336d9] dark:shadow-none transition-shadow sm:px-10 sm:py-12 dark:from-[#2a39c8] dark:to-[#161f78]", over && "ring-4 ring-yellow ring-offset-4 ring-offset-paper")}
      >
        {job ? (
          <div className="flex items-center gap-6 sm:gap-10">
            <Scanning src={job.preview} />
            <div role="status" aria-live="polite" className="min-w-0 flex-1">
            <p className="text-2xl font-bold">{job.message}</p>
            <p className="mt-1 truncate text-field-soft">{job.name}</p>
            <div className="mt-6 h-2 overflow-hidden rounded-full bg-[rgb(255_255_255/0.25)]"><div className={cx("h-full origin-left rounded-full bg-yellow transition-transform", job.fraction === undefined && "animate-pulse")} style={{ transform: `scaleX(${job.fraction ?? 0.08})` }} /></div>
            <p className="mt-4 text-field-soft">Reading happens on this device. The bill is not uploaded.</p>
            </div>
          </div>
        ) : (
          <div className="relative min-h-40 sm:pr-56">
            <Stack />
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

      <h2 className="mt-9 mb-3 text-xl">Or add it yourself</h2>
      <ul className="rows">
        {OTHER.map(([href, title, note, Icon, look]) => (
          <li key={href}><Link href={href} className="group flex min-h-20 items-center gap-4 rounded-lg px-2 py-2 transition-colors hover:bg-wash"><span className={cx("grid size-13 shrink-0 place-items-center rounded-xl transition-transform group-hover:-rotate-6", look)}><Icon size={24} aria-hidden /></span><span><b className="block">{title}</b><span className="text-soft">{note}</span></span></Link></li>
        ))}
      </ul>
    </Page>
  );
}
