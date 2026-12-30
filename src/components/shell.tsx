"use client";
import { CalendarClock, ChartColumn, House, LockKeyhole, Plus, Receipt, Refrigerator, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { BASE, BRAND } from "@/lib/brand";
import { useDB } from "@/lib/store";
import { cx, Notice, Toaster } from "./ui";

const NAV = [
  ["/home", "Home", House],
  ["/transactions", "Bills", Receipt],
  ["/products", "Products", Refrigerator],
  ["/recurring", "Recurring", CalendarClock],
  ["/reports", "Reports", ChartColumn],
  ["/settings", "Settings", Settings],
] as const;

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 text-2xl leading-none font-extrabold tracking-tight [font-stretch:118%]", className)}>
      <svg viewBox="0 0 28 40" className="h-7 w-auto" aria-hidden><path d="M0 0h28v40l-4.7-4-4.6 4-4.7-4-4.7 4-4.6-4L0 40z" fill="currentColor" /><path d="M6 10h16M6 18h16M6 26h9" stroke="var(--logo-line, var(--field))" strokeWidth="3.5" strokeLinecap="round" /></svg>
      {BRAND}
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, "");
  const db = useDB();
  const on = (href: string) => path === href || path.startsWith(href + "/");

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register(`${BASE}/sw.js?build=${process.env.NEXT_PUBLIC_BUILD}&engine=${process.env.NEXT_PUBLIC_ENGINE}`).catch(() => {});
  }, []);

  // An installed app can stay open for days. When someone comes back to it, move to the newest version,
  // but never while they are in the middle of adding or editing something.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || /\/(add|review|edit|import)/.test(path)) return;
    const check = async () => {
      if (document.visibilityState !== "visible" || document.querySelector("dialog[open]")) return;
      const now = await fetch(`${BASE}/version.json`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      const key = `tried-${now?.build}`;
      if (!now?.build || now.build === process.env.NEXT_PUBLIC_BUILD || sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1"); // once only, so a half-finished deploy cannot cause a loop
      location.reload();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [path]);

  return (
    <div className="min-h-dvh bg-canvas [--logo-line:var(--paper)] lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-paper focus:px-4 focus:py-3">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-paper p-4 lg:flex">
        <Link href="/home" className="mt-2 mb-6 rounded-lg px-3 py-2 text-blue dark:text-ink"><Logo /></Link>
        <Link href="/add" className="btn btn-main mb-5 min-h-12"><Plus size={20} aria-hidden />Add record</Link>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {NAV.map(([href, label, Icon]) => (
            <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={cx("flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold transition-colors", on(href) ? "bg-ink text-paper" : "text-soft hover:bg-wash hover:text-ink")}>
              <Icon size={20} aria-hidden />{label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto flex gap-2.5 px-3 pt-6 pb-2 text-sm text-soft"><LockKeyhole size={17} className="mt-0.5 shrink-0" aria-hidden /><span>Stored only in this browser. <Link className="link" href="/settings">Make a backup</Link></span></p>
      </aside>

      <div className="min-w-0 pb-28 lg:pb-0">
        <header className="flex items-center justify-between px-4 pt-3 lg:hidden">
          <Link href="/home" className="flex min-h-11 items-center rounded-lg text-blue dark:text-ink"><Logo className="text-xl" /></Link>
          <div className="-mr-2 flex">
          <Link href="/recurring" aria-label="Recurring bills" className="grid size-11 place-items-center rounded-full text-soft hover:bg-wash hover:text-ink"><CalendarClock size={22} aria-hidden /></Link>
          <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center rounded-full text-soft hover:bg-wash hover:text-ink"><Settings size={22} aria-hidden /></Link>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="outline-none">
          {db.error && <div className="p-4"><Notice tone="red">{db.error}</Notice></div>}
          {db.ready ? children : <Loading />}
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto grid max-w-md grid-cols-5 rounded-[1.75rem] bg-[#14152b] px-1.5 text-[#c3c6e4] shadow-[0_18px_36px_-12px_rgb(12_13_34/0.55)] lg:hidden dark:border dark:border-line dark:bg-[#2b2b29] dark:text-soft dark:shadow-[0_18px_36px_-8px_rgb(0_0_0/0.7)]">
        {[NAV[0], NAV[1], null, NAV[2], NAV[4]].map((n) => {
          if (!n) return <Link key="add" href="/add" aria-label="Add record" className="m-auto grid size-13 place-items-center rounded-full bg-yellow text-on-yellow transition-transform active:scale-95"><Plus size={26} strokeWidth={2.5} aria-hidden /></Link>;
          const [href, label, Icon] = n;
          return (
            <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={cx("flex min-h-17 flex-col items-center justify-center gap-1 rounded-2xl text-sm leading-none font-semibold", on(href) && "text-[#fff]")}>
              <Icon size={22} strokeWidth={on(href) ? 2.5 : 2} className={on(href) ? "text-[#ffe55c]" : ""} aria-hidden />{label}
            </Link>
          );
        })}
      </nav>
      <Toaster />
    </div>
  );
}

function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8" aria-label="Loading" role="status">
      <div className="h-9 w-52 animate-pulse rounded-lg bg-line" />
      <div className="mt-7 h-56 animate-pulse rounded-3xl bg-line" />
    </div>
  );
}
