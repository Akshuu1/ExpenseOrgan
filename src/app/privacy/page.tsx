import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shell";
import { BRAND, CONTACT } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy",
  description: `What ${BRAND} keeps, where it keeps it, and how to delete it.`,
};

const UPDATED = "30 December 2026"; // change this together with the text

const RECEIVED = [["Your bills", 0], ["Your records", 0], ["Accounts", 0], ["Cookies", 0]] as const;

const PARTS: [string, ReactNode][] = [
  ["What is kept, and where", <>
    <p>Everything you add is kept in the storage of the browser you are using: bills and photos, the text read from them, amounts, products, warranties, reminders, and your name if you typed one.</p>
    <p>Bills are read on your own device. If {BRAND} learns from your corrections, that also happens there. You can switch it off in Settings.</p>
  </>],
  ["What reaches the internet", <>
    <p>Opening the app downloads its pages and reading tools from our host, Vercel. Like any website host, Vercel sees the technical details of that request: your IP address, your browser and the address of the page. A page address can hold a random record number, but never what the record says.</p>
    <p>The app does not send your bills or records to us or to Vercel. There are no ads, and the app sets no cookies.</p>
    <p>To know how many people use {BRAND}, Vercel counts page visits for us. A visit holds the name of the page, the site you came from, your country, and the kind of device and browser. It never holds a bill, a record or your name. We see only the totals, and Vercel’s count cannot follow a person from one day to the next. If “Do not track” or “Global Privacy Control” is on in your browser, your visits are not counted.</p>
  </>],
  ["Who can see your records", <>
    <p>Anyone who can open this browser on your device. {BRAND} has no password of its own, so use your screen lock, and do not use the app on a shared computer.</p>
    <p>Backup and export files are not encrypted. Once you download, send or upload one, it is up to you who can open it. Events you add to your calendar are kept by your calendar app.</p>
  </>],
  ["Deleting and moving your data", <>
    <p>You can delete a single record, a single file, or everything at once in Settings. We have no copy, so we cannot bring back what you delete, or what is lost when the browser’s data is cleared.</p>
    <p>To move to another device, download a backup in Settings and restore it there.</p>
  </>],
  ["If this changes", <p key="p">A later version may offer accounts and sharing, which would need a server. That would be your choice, and this page would say so first.</p>],
];

export default function Privacy() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas [--logo-line:var(--canvas)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-8 sm:py-5">
        <Link href="/" aria-label={`${BRAND}, front page`} className="flex min-h-11 items-center rounded-lg text-blue dark:text-ink"><Logo /></Link>
        <Link href="/home" className="btn btn-soft">Open app</Link>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-14 sm:px-8 sm:pb-24">
        <div className="mt-2 grid items-center gap-x-14 gap-y-8 rounded-3xl bg-mint px-5 pt-8 pb-9 text-on-mint sm:p-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div>
            <LockKeyhole size={34} aria-hidden />
            <h1 className="mt-4 text-[clamp(2.05rem,9.6vw,3.25rem)] leading-[1.06] font-extrabold lg:text-[3.6rem]">Your bills never leave your device.</h1>
            <p className="mt-4 max-w-[48ch] text-lg sm:mt-5 sm:text-xl">Unless you send them somewhere yourself. This page says what {BRAND} keeps, where, and how to delete it.</p>
            <p className="mt-4">Last updated {UPDATED}</p>
          </div>
          <div className="w-full max-w-sm rotate-1 justify-self-center drop-shadow-[0_14px_16px_var(--lift)] sm:rotate-2">
            <div className="torn rounded-t-xl bg-paper px-5 pt-5 text-ink sm:px-7 sm:pt-6">
              <h2 className="text-xl">What we receive</h2>
              <dl className="num mt-3 space-y-1.5 border-t border-dashed border-edge pt-3 text-lg">
                {RECEIVED.map(([what, n]) => <div key={what} className="flex justify-between"><dt>{what}</dt><dd className="font-extrabold">{n}</dd></div>)}
              </dl>
            </div>
          </div>
        </div>
        <div className="panel mt-5 divide-y divide-line px-5 sm:mt-6 sm:px-12">
          {[...PARTS, ...(CONTACT ? [["Questions", <p key="c">Write to <a className="link inline-flex min-h-11 items-center" href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>] as [string, ReactNode]] : [])].map(([title, text]) => (
            <section key={title} className="grid gap-x-14 gap-y-2.5 py-7 sm:py-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
              <h2 className="text-xl sm:text-2xl">{title}</h2>
              <div className="max-w-[65ch] space-y-3 sm:text-lg">{text}</div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
