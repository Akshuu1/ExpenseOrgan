"use client";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "./ui";

/** The rows of the Settings page. A setting shows its name and what it is set to; the controls open under it. */
export const ROW = "flex min-h-18 w-full items-center gap-3.5 py-3 text-left transition-colors hover:bg-wash disabled:opacity-50";

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-8 first:mt-0"><h2 className="mb-2.5 px-1 text-base font-semibold text-soft">{title}</h2><div className="rows">{children}</div></section>;
}

export function Line({ icon: Icon, title, note, red }: { icon: LucideIcon; title: string; note?: string; red?: boolean }) {
  return (
    <>
      <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-xl", red ? "bg-rose text-on-rose" : "bg-wash text-ink")}><Icon size={20} /></span>
      <span className="min-w-0 flex-1"><b className={cx("block leading-snug font-semibold", red && "text-red")}>{title}</b>{note && <span className="block truncate text-[0.9375rem] leading-snug text-soft">{note}</span>}</span>
    </>
  );
}

/** A setting that does one thing when pressed. */
export function Act({ onClick, disabled, ...line }: { icon: LucideIcon; title: string; note?: string; red?: boolean; disabled?: boolean; onClick: () => unknown }) {
  return <button type="button" className={ROW} disabled={disabled} onClick={onClick}><Line {...line} /></button>;
}

/** A setting whose controls open under it. Only one is open at a time. A link to #id opens it. */
export function Fold({ id, icon, title, value, children }: { id?: string; icon: LucideIcon; title: string; value?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!id) return;
    const open = () => { if (location.hash === `#${id}`) { ref.current!.open = true; ref.current!.scrollIntoView({ block: "center" }); } };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [id]);
  return (
    <details ref={ref} id={id} name="setting" className="group/fold">
      <summary className={cx(ROW, "-mx-4 !w-[calc(100%+2rem)] list-none px-4 [&::-webkit-details-marker]:hidden")}><Line icon={icon} title={title} note={value} /><ChevronDown size={20} aria-hidden className="shrink-0 text-soft transition-transform duration-200 group-open/fold:rotate-180" /></summary>
      <div className="pt-2 pb-5">{children}</div>
    </details>
  );
}
