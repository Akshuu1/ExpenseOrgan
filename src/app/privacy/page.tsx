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

const RECEIVED = [["Your bills", 0], ["Your records", 0], ["Accounts", 0], ["Trackers", 0]] as const;

const PARTS: [string, ReactNode][] = [
  ["What is kept, and where", <>
    <p>Everything you add is kept in the storage of the browser you are using: bills and photos, the text read from them, amounts, products, warranties, reminders, and your name if you typed one.</p>
    <p>Bills are read on your own device. If {BRAND} learns from your corrections, that also happens there. You can switch it off in Settings.</p>
  </>],
  ["What reaches the internet", <>
    <p>Opening the app downloads its pages and reading tools from our host, Vercel. Like any website host, Vercel sees the technical details of that request: your IP address, your browser and the address of the page. A page address can hold a random record number, but never what the record says.</p>
    <p>The app does not send your bills or records to us or to Vercel. There are no ads, no analytics and no cookies set by the app.</p>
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
    <>
      <div className="on-field overflow-hidden bg-field text-on-field">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" aria-label={`${BRAND}, front page`} className="flex min-h-11 items-center rounded-lg"><Logo /></Link>
          <Link href="/home" className="btn border border-current hover:bg-on-field hover:text-field">Open app</Link>
        </header>
        <div className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-12 px-5 pt-10 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:pt-14 lg:pb-24">
          <div>
            <h1 className="text-[clamp(2.6rem,6vw,4.4rem)] leading-[1.02] font-extrabold">Your bills never leave your device.</h1>
            <p className="mt-6 max-w-[48ch] text-xl text-field-soft">Unless you send them somewhere yourself. This page says what {BRAND} keeps, where, and how to delete it.</p>
            <p className="mt-6 text-field-soft">Last updated {UPDATED}</p>
          </div>
          <div className="torn w-full max-w-sm rotate-2 justify-self-center rounded-t-lg bg-pink p-7 pb-10 text-on-pink">
            <h2 className="text-xl">What we receive</h2>
            <dl className="num mt-4 space-y-2 border-t border-dashed border-current pt-4 text-lg">
              {RECEIVED.map(([what, n]) => <div key={what} className="flex justify-between"><dt>{what}</dt><dd className="font-extrabold">{n}</dd></div>)}
            </dl>
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        {[...PARTS, ...(CONTACT ? [["Questions", <p key="c">Write to <a className="link" href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>] as [string, ReactNode]] : [])].map(([title, text]) => (
          <section key={title} className="grid gap-x-14 gap-y-3 border-b border-line py-8 first:pt-0 last:border-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
            <h2 className="text-2xl sm:text-3xl">{title}</h2>
            <div className="max-w-[65ch] space-y-4 text-lg">{text}</div>
          </section>
        ))}
      </main>
    </>
  );
}
