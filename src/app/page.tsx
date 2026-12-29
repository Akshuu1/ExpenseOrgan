import { Check, Search } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProductArt } from "@/components/art";
import { CategoryBadge } from "@/components/category-badge";
import { Logo } from "@/components/shell";
import { BRAND } from "@/lib/brand";

const FAQ = [
  ["Do I need an account?", "No. Open the app and start. Your records are saved in the browser you are using."],
  ["Where do my bills go?", "Nowhere. A bill is read on your own phone or computer, and the original stays there. There is no server that receives it."],
  ["What if it reads something wrong?", "You see the original next to what was read, and you confirm before it is saved. If the rows do not add up to the total, it tells you."],
  ["Does it work on handwritten bills?", "Partly. If the numbers are clear and add up, they are filled in, and you type the names. Printed bills and PDFs work best."],
  ["Can I use it on two devices?", "Not in sync yet. You can move everything across with a backup file."],
  ["Can my family share it?", "Not yet. Shared households need accounts, and they are the next big step."],
];

export default function Landing() {
  return (
    <>
      <div className="on-field overflow-hidden bg-field text-on-field">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Logo />
          <Link href="/home" className="btn border border-current hover:bg-on-field hover:text-field">Open app</Link>
        </header>
        <main className="mx-auto grid max-w-6xl items-center gap-x-10 gap-y-14 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] lg:pt-14 lg:pb-28">
          <div>
            <h1 className="text-[clamp(2.6rem,6vw,4.4rem)] leading-[1.02] font-extrabold">Everything you spend, purchase and own. Organised in one place.</h1>
            <p className="mt-6 max-w-[46ch] text-xl text-field-soft">Store bills, track expenses, manage purchases and keep product histories, without searching through scattered documents.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/home" className="btn min-h-13 bg-yellow px-6 text-lg text-on-yellow hover:bg-on-field hover:text-field">Get started</Link>
              <a href="#how" className="btn min-h-13 border border-current px-6 text-lg hover:bg-on-field hover:text-field">See how it works</a>
            </div>
          </div>
          <CopySet />
        </main>
      </div>

      <Kinds />

      <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8 sm:py-28">
        <h2 className="max-w-[18ch] text-4xl sm:text-6xl">Upload it. Check it. Done.</h2>
        <div className="mt-12 grid gap-x-6 gap-y-12 lg:grid-cols-6">
          <Step className="lg:col-span-3" title="Upload any bill" text="A PDF from email, a photo of a paper receipt, or a bill shared from WhatsApp on Android.">
            <div className="grid h-72 place-items-center overflow-hidden rounded-2xl bg-field">
              <div className="relative h-56 w-44 -rotate-3 overflow-hidden rounded-md bg-[#fff] p-4 text-[#14152b]">
                <p className="font-bold">Spice Garden</p><p className="text-sm text-[#575970]">Table 7, 2 Dec</p>
                <div className="num mt-3 space-y-2 border-t border-dashed border-current pt-3 text-sm">{[["Paneer masala", "560"], ["Lime soda", "180"], ["Service", "37"], ["Tax", "39"]].map(([x, y]) => <p key={x} className="flex justify-between"><span>{x}</span><span>{y}</span></p>)}</div>
                <p className="num mt-3 flex justify-between font-extrabold"><span>Total</span><span>₹816</span></p>
                <div className="scan absolute inset-x-0 h-1 bg-[#2336d9] shadow-[0_-16px_24px_8px_rgb(35_54_217/0.25)]" />
              </div>
            </div>
          </Step>
          <Step className="lg:col-span-3" title="Check what was read" text="Shop, date, total and every item, side by side with the original. Anything unsure is marked.">
            <div className="flex h-72 flex-col justify-center gap-3 overflow-hidden rounded-2xl bg-pink px-6 sm:px-10">
              {[["Merchant", "Spice Garden"], ["Date", "2 December"], ["Total", "₹816"]].map(([l, v], i) => (
                <div key={l} className="flex items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3 text-ink"><span className="text-soft">{l}</span><b className="num flex items-center gap-2">{v}{i === 0 ? <span className="rounded-full bg-yellow px-2.5 text-sm text-on-yellow">Check this</span> : <Check size={20} className="text-green" aria-hidden />}</b></div>
              ))}
            </div>
          </Step>
          <Step className="lg:col-span-6" wide title="Find it in seconds" text="Type it the way you would say it. Months, amounts, shops, invoice numbers and single items all work.">
            <div className="flex h-full min-h-72 flex-col justify-center gap-3 overflow-hidden rounded-2xl bg-yellow p-6 sm:px-10">
              <div className="flex min-h-14 items-center gap-3 rounded-xl bg-paper px-4 text-lg text-ink"><Search size={22} className="shrink-0 text-soft" aria-hidden /><span>Electricity bills from October</span></div>
              <div className="flex items-center gap-3 rounded-xl bg-paper px-4 py-3 text-ink"><CategoryBadge id="bills-utilities" /><span className="flex-1"><b className="block">Electricity bill</b><span className="text-soft">5 Oct, BESCOM</span></span><b className="num">₹1,545</b></div>
            </div>
          </Step>
        </div>
      </section>

      <section className="overflow-hidden bg-pink text-on-pink">
        <div className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <h2 className="text-4xl sm:text-6xl">A fridge gets a history. A sandwich does not.</h2>
            <p className="mt-6 max-w-[52ch] text-lg">Most bills are just spending: dinner, fuel, electricity. They are saved, sorted and counted, and that is all.</p>
            <p className="mt-4 max-w-[52ch] text-lg">Products on a bill go to your Products by themselves; untick any you do not want. Each one gets its own page with the bill, warranty, repairs and what it has cost you so far.</p>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-4 sm:gap-8">
            <ProductArt categoryId="refrigerators" className="w-[175%] max-w-none -translate-x-[21%]" />
            <ol className="relative space-y-6 border-l-2 border-current pl-6">
              {[["14 Nov 2025", "Bought for ₹26,990"], ["2 May 2026", "Gas refill, ₹2,800"], ["14 Oct 2026", "Warranty ends in 30 days"], ["Today", "₹29,790 so far"]].map(([d, w], i) => (
                <li key={d} className="relative"><span className={`absolute top-1.5 -left-[2.05rem] size-4 rounded-full border-2 border-current ${i === 2 ? "bg-yellow" : "bg-pink"}`} /><span>{d}</span><b className="num block text-lg leading-snug">{w}</b></li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-end gap-x-16 gap-y-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
        <div>
          <h2 className="max-w-[20ch] text-4xl sm:text-6xl">See the month without doing the sums</h2>
          <p className="mt-5 max-w-[62ch] text-lg text-soft">Spending by category, shop, month and payment method. One supermarket bill with vegetables and a T-shirt is split between the two. Refunds are taken off. Rent and subscriptions show up before they are due, and nothing is marked paid until you say so. Export to PDF, Excel or CSV.</p>
        </div>
        <figure>
          <ul className="num space-y-4">
            {[["Home & living", "home-living", 22000], ["Shopping & fashion", "shopping-fashion", 4880], ["Grocery & household", "grocery-household", 2140], ["Bills & utilities", "bills-utilities", 2333], ["Food & dining", "food-dining", 1640]].sort((a, b) => Number(b[2]) - Number(a[2])).map(([n, id, v]) => (
              <li key={n} className="flex items-center gap-4"><CategoryBadge id={String(id)} /><span className="flex-1"><span className="flex justify-between text-lg"><b className="font-semibold">{n}</b><span>₹{Number(v).toLocaleString("en-IN")}</span></span><span className="mt-1 block h-4 rounded-r-[4px] bg-blue" style={{ width: `${(Number(v) / 22000) * 100}%` }} /></span></li>
            ))}
          </ul>
          <figcaption className="mt-4 text-soft">A sample month</figcaption>
        </figure>
      </section>

      <section className="bg-yellow text-on-yellow">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-2">
          <h2 className="text-4xl sm:text-6xl">Your bills stay with you</h2>
          <div className="space-y-5 text-lg">
            <p>A bill can show your address, your medicines and your habits. So {BRAND} reads it on your device and keeps it there. No upload, no account, no tracking.</p>
            <p>You can take everything out as a backup file, or delete it all, whenever you like.</p>
            <p><Link href="/privacy" className="font-semibold underline underline-offset-4">Read the privacy page</Link></p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <h2 className="text-4xl">Pricing</h2>
          <p className="mt-4 text-lg">Free while we test it. Everything on this page is included.</p>
          <p className="mt-3 text-lg text-soft">A paid plan may come later for syncing and family sharing. Your own data on your own device will not be locked behind it.</p>
          <Link href="/home" className="btn btn-main mt-7 min-h-13 px-6 text-lg">Get started</Link>
        </div>
        <div>
          <h2 className="text-4xl">Questions</h2>
          <div className="rows mt-4">{FAQ.map(([q, a]) => <details key={q}><summary className="flex min-h-14 items-center text-lg font-semibold">{q}</summary><p className="max-w-[62ch] pb-5 text-lg text-soft">{a}</p></details>)}</div>
        </div>
      </section>
      <footer className="on-field bg-field text-on-field"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8"><Logo /><p className="text-field-soft">Every bill deserves a record.</p><Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy</Link></div></footer>
    </>
  );
}

/** One bill, three copies, like a carbon-copy bill book: the record, the product, the reminder. */
function CopySet() {
  return (
    <div className="copies relative mx-auto h-[31rem] w-full max-w-[33rem]" role="img" aria-label="One fridge invoice becomes three records: the bill, a product page with total cost, and a warranty reminder">
      <div className="copy-c absolute right-0 bottom-0 w-[62%] rounded-lg bg-[#ffe55c] p-5 text-[#3a3000] shadow-[0_18px_40px_rgb(8_12_60/0.35)]">
        <p className="mt-24 text-lg font-bold">Warranty ends in 30 days</p>
        <p>Refrigerator 253L, Samsung</p>
      </div>
      <div className="copy-b absolute top-[34%] right-0 w-[64%] rounded-lg bg-[#ffcfe0] p-5 text-[#4a0a26] shadow-[0_18px_40px_rgb(8_12_60/0.35)]">
        <div className="ml-[36%]"><p className="text-lg font-bold">Refrigerator 253L</p><p>Cost so far</p><p className="num text-2xl font-extrabold">₹29,790</p></div>
        <div className="mt-3 mb-2 ml-[36%] space-y-1 border-t border-dashed border-current pt-3 text-[0.95rem]"><p>Bought 14 Nov</p><p>Gas refill, ₹2,800</p></div>
      </div>
      <div className="copy-a torn absolute top-0 left-0 w-[58%] rounded-t-lg bg-[#fff] p-5 text-[#14152b]">
        <p className="text-lg font-bold">Sharma Electronics</p>
        <p className="text-[#575970]">Invoice SE/0471</p>
        <div className="num mt-4 space-y-2 border-t border-dashed border-current pt-4 text-[0.95rem]">
          {[["Refrigerator", "26,990"], ["Extension board × 2", "900"], ["Installation", "500"], ["Delivery", "300"]].map(([a, b]) => <p key={a} className="flex justify-between gap-2"><span>{a}</span><span>{b}</span></p>)}
        </div>
        <p className="num mt-4 flex items-baseline justify-between border-t border-dashed border-current pt-3 font-bold"><span>Total</span><span className="text-2xl font-extrabold">₹28,690</span></p>
      </div>
    </div>
  );
}

function Step({ title, text, children, className, wide }: { title: string; text: string; children: ReactNode; className: string; wide?: boolean }) {
  return (
    <div className={`${className} ${wide ? "grid gap-6 lg:grid-cols-2 lg:items-center" : ""}`}>
      <div aria-hidden className={wide ? "lg:order-2" : ""}>{children}</div>
      <div className={wide ? "lg:pr-10" : "mt-5"}><h3 className="text-2xl sm:text-3xl">{title}</h3><p className="mt-2 max-w-[48ch] text-lg text-soft">{text}</p></div>
    </div>
  );
}

const BILLS = [
  ["Dinner", "Spice Garden", "816", "bg-pink text-on-pink", "-rotate-3"], ["Electricity", "BESCOM", "1,390", "bg-yellow text-on-yellow", "rotate-2"], ["Jeans and shirts", "Zara", "6,470", "bg-sky text-on-sky", "-rotate-1"],
  ["Medicines", "City Pharmacy", "342", "bg-pink text-on-pink", "rotate-3"], ["Washing machine", "Croma", "24,990", "bg-yellow text-on-yellow", "-rotate-2"], ["Broadband", "ACT Fibernet", "943", "bg-sky text-on-sky", "rotate-1"], ["Car service", "Sri Motors", "4,200", "bg-pink text-on-pink", "-rotate-3"],
] as const;
/** The point of the product in one row: every kind of bill belongs here. */
function Kinds() {
  return (
    <div role="img" aria-label="Bills for dinner, electricity, clothes, medicines, a washing machine, broadband and a car service" className="overflow-hidden pt-12 sm:pt-16">
      <div className="flex justify-center gap-4 px-4 sm:gap-6">
        {BILLS.map(([what, who, sum, look, tilt]) => (
          <div key={what} className={`torn w-44 shrink-0 rounded-t-lg px-4 pt-4 transition-transform duration-300 hover:-translate-y-2 ${look} ${tilt}`}>
            <p className="truncate text-sm">{who}</p><p className="mt-1 h-12 leading-tight font-bold">{what}</p><p className="num mt-3 border-t border-dashed border-current pt-2 text-xl font-extrabold">₹{sum}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
