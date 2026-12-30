"use client";
import { cx } from "@/lib/cx";
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { symbolOf } from "@/lib/money";
import { allCategories, getFile, reason, useDB } from "@/lib/store";

export { cx };

type Look = "main" | "line" | "soft" | "text" | "red";
export function Button({ look = "line", className, type = "button", ...p }: ComponentProps<"button"> & { look?: Look }) {
  return <button type={type} className={cx("btn", `btn-${look}`, className)} {...p} />;
}
export function LinkButton({ look = "line", className, ...p }: ComponentProps<typeof Link> & { look?: Look }) {
  return <Link className={cx("btn", `btn-${look}`, className)} {...p} />;
}

export function Page({ title, actions, children, narrow }: { title: ReactNode; actions?: ReactNode; children: ReactNode; narrow?: boolean }) {
  return (
    <div className={cx("mx-auto w-full px-4 py-6 sm:px-8 sm:py-8", narrow ? "max-w-3xl" : "max-w-6xl")}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h1 className="min-w-0 text-[1.75rem] break-words sm:text-[2.125rem]">{title}</h1>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Section({ title, action, children, className, card }: { title: string; action?: ReactNode; children: ReactNode; className?: string; card?: boolean }) {
  return (
    <section className={cx(card ? "panel mt-6 px-5 pt-3 pb-5 first:mt-0 sm:px-6" : "mt-10 first:mt-0", className)}>
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Label + control + hint. The control receives the ids it needs to be announced properly. */
export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; className?: string; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className="mb-1 block text-[0.9375rem] font-semibold">{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-n` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}-n`} className={cx("mt-1 text-sm", error ? "font-semibold text-red" : "text-soft")}>{note}</p>}
    </div>
  );
}

type TextProps = Omit<ComponentProps<"input">, "onChange" | "value"> & { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string; wrap?: string };
export function Text({ label, hint, error, wrap, onChange, className, ...p }: TextProps) {
  return <Field label={label} hint={hint} error={error} className={wrap}>{(a) => <input className={cx("control", className)} max={p.type === "date" ? "2100-12-31" : undefined} onChange={(e) => onChange(e.target.value)} {...p} {...a} />}</Field>;
}
/** A money box with its currency sign inside. */
export function Amount({ label, hint, error, wrap, onChange, currency, ...p }: TextProps & { currency: string }) {
  const sign = symbolOf(currency);
  return (
    <Field label={label} hint={hint} error={error} className={wrap}>
      {(a) => (
        <div className="relative">
          <span aria-hidden className="num pointer-events-none absolute inset-y-0 left-3 flex items-center text-soft">{sign}</span>
          <input inputMode="decimal" autoComplete="off" placeholder="0" className="control num" style={{ paddingLeft: `calc(${sign.length}ch + 1.25rem)` }} onChange={(e) => onChange(e.target.value)} {...p} {...a} />
        </div>
      )}
    </Field>
  );
}

export function Area({ label, value, onChange, hint, wrap }: { label: string; value: string; onChange: (v: string) => void; hint?: string; wrap?: string }) {
  return <Field label={label} hint={hint} className={wrap}>{(a) => <textarea rows={2} className="control" value={value} onChange={(e) => onChange(e.target.value)} {...a} />}</Field>;
}

export function Pick({ label, value, onChange, options, hint, wrap, error }: { label: string; value: string; onChange: (v: string) => void; options: readonly (readonly [string, string])[]; hint?: ReactNode; wrap?: string; error?: string }) {
  return (
    <Field label={label} hint={hint} className={wrap} error={error}>
      {(a) => <select className="control" value={value} onChange={(e) => onChange(e.target.value)} {...a}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
    </Field>
  );
}

export function CategoryOptions({ any }: { any?: string }) {
  const cats = allCategories(useDB());
  return (
    <>
      {any !== undefined && <option value="">{any}</option>}
      {cats.filter((c) => !c.parentId).map((g) => (
        <optgroup key={g.id} label={g.name}>
          <option value={g.id}>{g.name} (general)</option>
          {cats.filter((c) => c.parentId === g.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </optgroup>
      ))}
    </>
  );
}
export function CategoryPick({ label = "Category", value, onChange, error, wrap, hint, any = "Choose a category" }: { label?: string; value: string; onChange: (v: string) => void; error?: string; wrap?: string; hint?: string; any?: string }) {
  return <Field label={label} error={error} hint={hint} className={wrap}>{(a) => <select className="control" value={value} onChange={(e) => onChange(e.target.value)} {...a}><CategoryOptions any={any} /></select>}</Field>;
}

export function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
      <input type="checkbox" className="size-5 shrink-0 accent-blue" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, options, label, small }: { small?: boolean; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  // On a phone the row scrolls sideways, so bring the chosen one into view.
  useEffect(() => {
    const row = box.current, on = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={box} role="group" aria-label={label} className={cx("quiet-scroll flex overflow-x-auto", small ? "max-w-full rounded-full bg-wash p-1" : "-mx-4 gap-2 px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0")}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={cx("shrink-0 rounded-full font-semibold whitespace-nowrap transition-colors", small ? "min-h-9 px-3.5" : "min-h-11 border px-4", v === value ? (small ? "bg-paper text-ink shadow-[0_1px_3px_var(--lift)] dark:bg-[#54534e]" : "border-ink bg-ink text-paper") : small ? "text-soft hover:text-ink" : "border-line bg-paper text-ink hover:border-edge")}>{l}</button>
      ))}
    </div>
  );
}

export function Tag({ tone = "plain", children }: { tone?: "plain" | "yellow" | "red" | "green" | "pink"; children: ReactNode }) {
  const c = { plain: "bg-wash text-ink", yellow: "bg-sun text-on-sun", red: "bg-rose text-red dark:text-on-rose", green: "bg-mint text-on-mint", pink: "bg-rose text-on-rose" }[tone];
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap", c)}>{children}</span>;
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="panel px-6 py-10 sm:px-8">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-1.5 max-w-[60ch] text-soft">{children}</p>
      {action && <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Notice({ children, tone = "yellow" }: { children: ReactNode; tone?: "yellow" | "red" }) {
  return <div role={tone === "red" ? "alert" : undefined} className={cx("rounded-xl px-4 py-3", tone === "red" ? "border-2 border-red bg-paper text-red" : "bg-sun text-on-sun")}>{children}</div>;
}

/** A focused question. Used only when an answer is needed before going on. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} className="max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-paper p-6 text-ink">
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id={id} className="text-2xl">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-mt-1.5 -mr-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-wash"><X size={20} aria-hidden /></button>
      </div>
      {children}
    </dialog>
  );
}

// ---- short messages at the bottom, with undo ----
type Toast = { id: number; text: string; undo?: () => Promise<unknown> };
let toast: Toast | null = null;
let timer: ReturnType<typeof setTimeout>;
const subs = new Set<() => void>();
const show = (t: Toast | null) => { toast = t; subs.forEach((f) => f()); };
export function say(text: string, undo?: () => Promise<unknown>) {
  clearTimeout(timer);
  show({ id: Date.now(), text, undo });
  timer = setTimeout(() => show(null), undo ? 10_000 : 5_000);
}
export function Toaster() {
  const t = useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => toast, () => null);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center px-4 lg:bottom-6">
      {t && (
        <div key={t.id} className="toast-in pointer-events-auto flex min-h-12 items-center gap-4 rounded-xl bg-ink px-5 py-1.5 text-paper shadow-[0_8px_24px_rgb(12_13_34/0.3)]">
          <span>{t.text}</span>
          {t.undo && <button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => { const u = t.undo!; show(null); u().then(() => say("Undone"), () => say("That could not be undone.")); }}>Undo</button>}
        </div>
      )}
    </div>
  );
}

/** Runs a save, blocks double taps, and reports failure instead of swallowing it. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = async (fn: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      say(reason(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

/** A temporary address for a stored file, released when the screen closes. */
export function useFileUrl(docId: string | undefined) {
  const [file, setFile] = useState<{ id: string; url: string; blob: Blob } | null>(null);
  useEffect(() => {
    if (!docId) return;
    let url = "", live = true;
    getFile(docId).then((blob) => {
      if (!blob || !live) return;
      url = URL.createObjectURL(blob);
      setFile({ id: docId, url, blob });
    }).catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [docId]);
  return file?.id === docId ? file : null;
}

/** A figure that rolls to its new value, so changing the period visibly changes the number. */
export function Roll({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600;
    const t0 = performance.now();
    let id = requestAnimationFrame(function step(t) {
      const k = ms ? Math.min(1, (t - t0) / ms) : 1;
      const now = start + (value - start) * (1 - (1 - k) ** 4);
      from.current = now;
      setShown(k < 1 ? now : value);
      if (k < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <><span aria-hidden>{format(shown)}</span><span className="sr-only">{format(value)}</span></>;
}
