import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/shell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-canvas [--logo-line:var(--canvas)]">
      <header className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-8"><span className="text-blue dark:text-ink"><Logo /></span></header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-4 pb-16 sm:px-8 lg:grid-cols-2">
        <div>
          <h1 className="text-[clamp(2.05rem,9.6vw,3.25rem)] leading-[1.06] font-extrabold lg:text-[3.6rem]">This page is not on the bill.</h1>
          <p className="mt-5 max-w-[42ch] text-xl text-soft">The link may be old or mistyped. Your records are safe.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/home" className="btn btn-main">Go to my records</Link>
            <Link href="/" className="btn btn-line">About the app</Link>
          </div>
        </div>
        <div aria-hidden className="torn w-full max-w-sm rotate-2 justify-self-center rounded-t-xl bg-rose p-7 pb-10 text-on-rose">
          <p className="text-xl font-bold">Lost and found</p>
          <div className="mt-4 space-y-2 border-y border-dashed border-current py-4 text-lg">
            <p className="flex justify-between"><span>Pages found</span><span>0</span></p>
            <p className="flex justify-between"><span>Bills lost</span><span>0</span></p>
          </div>
          <p className="num mt-4 flex items-baseline justify-between text-lg font-bold">Total<span className="text-5xl font-extrabold">404</span></p>
        </div>
      </main>
    </div>
  );
}
