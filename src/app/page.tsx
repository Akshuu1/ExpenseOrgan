import { ArrowRight, CalendarClock, ChartColumn, Check, House, LockKeyhole, PenLine, Plus, Receipt, Refrigerator, ScanLine, Search, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProductArt } from "@/components/art";
import { CategoryBadge } from "@/components/category-badge";
import { Logo } from "@/components/shell";
import { StartBar } from "@/components/start-bar";
import { BRAND } from "@/lib/brand";

const FAQ = [
  ["Do I need an account?", "No. Open the app and start. Your records are saved in the browser you are using."],
  ["Where do my bills go?", "Nowhere. A bill is read on your own phone or computer, and the original stays there. There is no server that receives it."],
  ["What if it reads something wrong?", "You see the original next to what was read, and you confirm before it is saved. If the rows do not add up to the total, it tells you."],
  ["Does it work on handwritten bills?", "Partly. If the numbers are clear and add up, they are filled in, and you type the names. Printed bills and PDFs work best."],
  ["Can I use it on two devices?", "Not in sync yet. You can move everything across with a backup file."],
  ["Can my family share it?", "Not yet. Shared households need accounts, and they are the next big step."],
];

/** One made-up month, used in the phone and in the bars below it, so the two always agree. */
const MONTH: [string, string, number][] = [["Home & living", "home-living", 22000], ["Shopping & fashion", "shopping-fashion", 4880], ["Bills & utilities", "bills-utilities", 2333], ["Grocery & household", "grocery-household", 2140], ["Food & dining", "food-dining", 1640]];
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const SPENT = rupees(MONTH.reduce((a, [, , n]) => a + n, 0));

const WRAP = "mx-auto max-w-6xl px-4 sm:px-8";
const H2 = "text-[2rem] leading-[1.1] sm:text-5xl";

export default function Landing() {
  return (
    <div className="overflow-x-clip bg-canvas [--logo-line:var(--canvas)]">
      <header className={`${WRAP} flex items-center justify-between py-3 sm:py-5`}>
        <span className="text-blue dark:text-ink"><Logo /></span>
        <Link href="/home" className="btn btn-soft">Open app</Link>
      </header>

      <main>
        <section className={`${WRAP} grid items-center gap-x-12 gap-y-9 pt-5 sm:pt-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:pt-6`}>
          <div>
            <h1 className="text-[clamp(2.05rem,9.6vw,3.25rem)] leading-[1.06] font-extrabold lg:text-[3.9rem]">Everything you spend, purchase and own. Organised in one place.</h1>
            <p className="mt-4 max-w-[46ch] text-lg text-soft sm:mt-6 sm:text-xl">Store bills, track expenses, manage purchases and keep product histories, without searching through scattered documents.</p>
            <div data-start className="mt-6 flex flex-col gap-x-3 gap-y-1 sm:mt-8 sm:flex-row">
              <Link href="/home" className="btn btn-main min-h-13 px-6 text-lg">Get started<ArrowRight size={20} aria-hidden /></Link>
              <a href="#how" className="btn btn-text min-h-12 px-5 text-lg">See how it works</a>
            </div>
          </div>
          <Hero />
        </section>

        <Kinds />

        <section id="how" className={`${WRAP} scroll-mt-4 pt-16 sm:pt-28`}>
          <h2 className={H2}>Upload it. Check it. Done.</h2>
          <div className="mt-6 grid gap-4 sm:mt-10 sm:gap-5 lg:grid-cols-2">
            <Step title="Upload any bill" text="A PDF from email, a photo of a paper receipt, or a bill shared from WhatsApp on Android." look="bg-sky">
              <div className="relative mx-auto -mb-6 w-48 -rotate-3 overflow-hidden rounded-t-md bg-[#fff] p-4 text-[#14152b] shadow-[0_14px_30px_-12px_rgb(20_21_43/0.35)]">
                <p className="font-bold">Spice Garden</p><p className="text-sm text-[#575970]">Table 7, 2 Dec</p>
                <div className="num mt-3 space-y-1.5 border-t border-dashed border-current pt-3 text-sm">{[["Paneer masala", "560"], ["Lime soda", "180"], ["Service", "37"], ["Tax", "39"]].map(([x, y]) => <p key={x} className="flex justify-between"><span>{x}</span><span>{y}</span></p>)}</div>
                <p className="num mt-3 flex justify-between pb-5 font-extrabold"><span>Total</span><span>₹816</span></p>
                <div className="scan absolute inset-x-0 h-1 bg-[#2336d9] shadow-[0_-16px_24px_8px_rgb(35_54_217/0.25)]" />
              </div>
            </Step>
            <Step title="Check what was read" text="Shop, date, total and every item, side by side with the original. Anything unsure is marked." look="bg-rose">
              <div className="divide-y divide-line rounded-2xl bg-paper text-ink">
                {[["Merchant", "Spice Garden"], ["Date", "2 December"], ["Total", "₹816"]].map(([l, v], i) => (
                  <div key={l} className="flex min-h-13 items-center justify-between gap-3 px-4"><span className="text-soft">{l}</span><b className="num flex items-center gap-2 text-right">{v}{i === 0 ? <span className="shrink-0 rounded-full bg-sun px-2.5 text-sm whitespace-nowrap text-on-sun">Check this</span> : <Check size={20} className="text-green" />}</b></div>
                ))}
              </div>
            </Step>
            <Step wide title="Find it in seconds" text="Type it the way you would say it. Months, amounts, shops, invoice numbers and single items all work." look="bg-sun">
              <div className="space-y-2.5">
                <div className="flex min-h-13 items-center gap-3 rounded-2xl bg-paper px-4 text-ink"><Search size={20} className="shrink-0 text-soft" /><span>Electricity bills from October</span></div>
                <div className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-ink"><CategoryBadge id="bills-utilities" /><span className="flex-1"><b className="block">Electricity bill</b><span className="text-soft">5 Oct, BESCOM</span></span><b className="num">₹1,545</b></div>
              </div>
            </Step>
          </div>
        </section>

        <section className={`${WRAP} pt-16 sm:pt-28`}>
          <div className="grid items-center gap-x-14 gap-y-8 rounded-3xl bg-rose px-5 py-9 text-on-rose sm:p-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div>
              <h2 className={H2}>A fridge gets a history. A sandwich does not.</h2>
              <p className="mt-4 max-w-[52ch] sm:mt-6 sm:text-lg">Most bills are just spending: dinner, fuel, electricity. They are saved, sorted and counted, and that is all.</p>
              <p className="mt-3 max-w-[52ch] sm:text-lg">Products on a bill go to your Products by themselves; untick any you do not want. Each one gets its own page with the bill, warranty, repairs and what it has cost you so far.</p>
            </div>
            <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] items-center gap-3 sm:grid-cols-2 sm:gap-6">
              <ProductArt categoryId="refrigerators" className="w-[210%] max-w-none -translate-x-[26%] sm:w-[165%] sm:-translate-x-[20%]" />
              <ol className="relative space-y-5 border-l-2 border-current pl-6">
                {[["14 Nov 2025", "Bought for ₹26,990"], ["2 May 2026", "Gas refill, ₹2,800"], ["14 Oct 2026", "Warranty ends in 30 days"], ["Today", "₹29,790 so far"]].map(([d, w], i) => (
                  <li key={d} className="relative"><span className={`absolute top-1.5 -left-[2.05rem] size-4 rounded-full border-2 border-current ${i === 2 ? "bg-yellow" : "bg-rose"}`} /><span>{d}</span><b className="num block leading-snug sm:text-lg">{w}</b></li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className={`${WRAP} grid items-center gap-x-14 gap-y-7 pt-16 sm:pt-28 lg:grid-cols-2`}>
          <div>
            <h2 className={H2}>See the month without doing the sums</h2>
            <p className="mt-4 max-w-[62ch] text-soft sm:mt-5 sm:text-lg">Spending by category, shop, month and payment method. One supermarket bill with vegetables and a T-shirt is split between the two. Refunds are taken off. Rent and subscriptions show up before they are due, and nothing is marked paid until you say so. Export to PDF, Excel or CSV.</p>
          </div>
          <figure className="panel p-5 sm:p-7">
            <figcaption className="flex items-baseline justify-between gap-3"><span className="text-soft">A sample month</span><b className="num text-2xl font-extrabold">{SPENT}</b></figcaption>
            <ul className="num mt-5 space-y-4">
              {MONTH.map(([n, id, v]) => (
                <li key={n} className="flex items-center gap-3.5"><CategoryBadge id={id} /><span className="min-w-0 flex-1"><span className="flex justify-between gap-3"><b className="font-semibold">{n}</b><span>{rupees(v)}</span></span><span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-wash"><span className="block h-full rounded-full bg-blue" style={{ width: `${(v / MONTH[0][2]) * 100}%` }} /></span></span></li>
              ))}
            </ul>
          </figure>
        </section>

        <section className={`${WRAP} pt-16 sm:pt-28`}>
          <div className="grid gap-x-14 gap-y-5 rounded-3xl bg-mint px-5 py-9 text-on-mint sm:p-12 lg:grid-cols-2">
            <div>
              <LockKeyhole size={34} aria-hidden />
              <h2 className={`${H2} mt-4`}>Your bills stay with you</h2>
            </div>
            <div className="space-y-3 sm:space-y-4 sm:text-lg">
              <p>A bill can show your address, your medicines and your habits. So {BRAND} reads it on your device and keeps it there. No upload, no account, no ads.</p>
              <p>You can take everything out as a backup file, or delete it all, whenever you like.</p>
              <p><Link href="/privacy" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Read the privacy page</Link></p>
            </div>
          </div>
        </section>

        <section className={`${WRAP} grid items-start gap-x-14 gap-y-14 pt-16 pb-16 sm:pt-28 sm:pb-28 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]`}>
          <div>
            <h2 className={H2}>Pricing</h2>
            <p className="mt-4 text-lg font-semibold">Free while we test it. Everything on this page is included.</p>
            <p className="mt-2 text-soft sm:text-lg">A paid plan may come later for syncing and family sharing. Your own data on your own device will not be locked behind it.</p>
            <div data-start className="mt-6"><Link href="/home" className="btn btn-main min-h-13 px-6 text-lg max-sm:w-full">Get started<ArrowRight size={20} aria-hidden /></Link></div>
          </div>
          <div>
            <h2 className={H2}>Questions</h2>
            <div className="panel mt-5 divide-y divide-line px-5">{FAQ.map(([q, a]) => <details key={q} className="group"><summary className="flex min-h-15 list-none items-center justify-between gap-4 py-3 font-semibold sm:text-lg [&::-webkit-details-marker]:hidden">{q}<Plus size={20} className="shrink-0 text-soft transition-transform duration-200 group-open:rotate-45" aria-hidden /></summary><p className="max-w-[62ch] pb-5 text-soft">{a}</p></details>)}</div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line max-sm:pb-24">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-6`}><span className="text-blue dark:text-ink"><Logo /></span><p className="text-soft max-sm:order-last max-sm:w-full">Every bill deserves a record.</p><Link href="/privacy" className="link inline-flex min-h-11 items-center">Privacy</Link></div>
      </footer>
      <StartBar />
    </div>
  );
}

/** The paper bill on one side, the app it turns into on the other. */
function Hero() {
  return (
    <div role="img" aria-label="A paper fridge invoice next to the app, which shows the month's spending, an unpaid electricity bill and a warranty about to end" className="relative h-[27rem] overflow-hidden rounded-3xl bg-field bg-linear-to-br from-[#2b3fe6] to-[#1b29b0] shadow-[0_24px_40px_-28px_#2336d9] sm:h-[30rem] lg:h-[35rem] dark:from-[#2a39c8] dark:to-[#161f78]">
      <div className="absolute top-7 right-4 w-[15.5rem] rounded-t-[2.25rem] border-[6px] border-b-0 border-[#14152b] dark:border-[#0a0a0a] bg-canvas px-3 pt-4 pb-40 text-ink shadow-[0_24px_50px_-12px_rgb(8_12_60/0.6)] sm:right-12 sm:w-[18rem] lg:right-6 lg:w-[19rem]">
        <div className="flex items-center justify-between px-1 text-blue dark:text-ink"><Logo className="text-base" /><span className="flex gap-2.5 text-soft"><CalendarClock size={17} /><Settings size={17} /></span></div>
        <p className="mt-4 px-1 text-sm text-soft">Spent this month</p>
        <p className="num px-1 text-[2.1rem] leading-tight font-extrabold [font-stretch:112%]">{SPENT}</p>
        <svg viewBox="0 0 200 60" className="wipe mt-1 w-full">
          <path d="M2 34L30 30L52 31L78 24L112 22L132 10L170 8V58H2Z" className="fill-blue opacity-10" /><path d="M2 36L40 31L90 26L140 22L198 20" fill="none" className="stroke-edge" strokeWidth="1.5" strokeDasharray="2 4" />
          <path d="M2 34L30 30L52 31L78 24L112 22L132 10L170 8" fill="none" className="stroke-blue" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /><circle cx="170" cy="8" r="4" className="fill-blue" />
        </svg>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[0.8125rem] leading-tight font-bold">
          <div className="row-span-2 flex flex-col justify-between rounded-2xl bg-field p-3 text-on-field"><span className="grid size-9 place-items-center rounded-xl bg-yellow text-on-yellow"><ScanLine size={19} /></span>Upload a bill</div>
          <div className="space-y-2 rounded-2xl bg-lilac p-3 text-on-lilac"><PenLine size={16} /><p>Type an expense</p></div>
          <div className="space-y-2 rounded-2xl bg-mint p-3 text-on-mint"><Refrigerator size={16} /><p>Add a product</p></div>
          <div className="space-y-2 rounded-2xl bg-sun p-3 text-on-sun"><Receipt size={16} /><p>Electricity bill<span className="block font-normal">Unpaid</span></p></div>
          <div className="space-y-2 rounded-2xl bg-sun p-3 text-on-sun"><ShieldCheck size={16} /><p>Refrigerator<span className="block font-normal">30 days left</span></p></div>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex justify-end pr-4 sm:pr-12 lg:pr-6">
        <div className="w-[15.5rem] border-x-[6px] border-[#14152b] dark:border-[#0a0a0a] px-2 pb-3 sm:w-[18rem] lg:w-[19rem]"><div className="flex items-center justify-around rounded-2xl bg-[#14152b] py-2 text-[#c3c6e4] dark:bg-[#2b2b29] dark:text-soft"><House size={18} className="text-[#ffe55c]" /><Receipt size={18} /><span className="grid size-9 place-items-center rounded-full bg-yellow text-on-yellow"><Plus size={18} /></span><Refrigerator size={18} /><ChartColumn size={18} /></div></div>
      </div>
      <div className="paper-in absolute bottom-3 left-2.5 drop-shadow-[0_14px_18px_rgb(8_12_60/0.4)] sm:bottom-8 sm:left-8 lg:left-4">
        <div className="torn w-[9.25rem] rounded-t-md bg-[#fff] px-3.5 pt-3.5 text-[0.8125rem] text-[#14152b] sm:w-48 sm:px-5 sm:text-[0.9375rem]">
          <p className="font-bold">Sharma Electronics</p>
          <p className="text-[#575970]">Invoice SE/0471</p>
          <div className="num mt-2.5 space-y-1 border-t border-dashed border-current pt-2.5">{[["Refrigerator", "26,990"], ["Board × 2", "900"], ["Installation", "500"], ["Delivery", "300"]].map(([a, b]) => <p key={a} className="flex justify-between gap-2"><span>{a}</span><span>{b}</span></p>)}</div>
          <p className="num mt-2.5 flex items-baseline justify-between border-t border-dashed border-current pt-2 font-bold"><span>Total</span><span className="text-lg font-extrabold">₹28,690</span></p>
        </div>
      </div>
    </div>
  );
}

function Step({ title, text, children, wide, look }: { title: string; text: string; children: ReactNode; wide?: boolean; look: string }) {
  return (
    <div className={`panel flex flex-col overflow-hidden ${wide ? "lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-center" : ""}`}>
      <div className="p-5 sm:p-7"><h3 className="text-xl sm:text-2xl">{title}</h3><p className="mt-1.5 max-w-[48ch] text-soft sm:text-lg">{text}</p></div>
      <div aria-hidden className={`mt-auto flex flex-col justify-center overflow-hidden px-5 py-6 sm:min-h-72 sm:px-10 ${look}`}>{children}</div>
    </div>
  );
}

const BILLS = [
  ["Dinner", "Spice Garden", "816", "bg-rose text-on-rose"], ["Electricity", "BESCOM", "1,390", "bg-sun text-on-sun"], ["Jeans and shirts", "Zara", "6,470", "bg-sky text-on-sky"],
  ["Medicines", "City Pharmacy", "342", "bg-mint text-on-mint"], ["Washing machine", "Croma", "24,990", "bg-lilac text-on-lilac"], ["Broadband", "ACT Fibernet", "943", "bg-sun text-on-sun"], ["Car service", "Sri Motors", "4,200", "bg-sky text-on-sky"],
] as const;
/** The point of the product in one row: every kind of bill belongs here. Swipes on a phone. */
function Kinds() {
  return (
    <div className="quiet-scroll mt-8 snap-x scroll-px-4 overflow-x-auto pt-2 sm:mt-14" tabIndex={0} role="group" aria-label="Examples of bills you can keep">
      <ul className="mx-auto flex w-max gap-3 px-4 sm:gap-4 sm:px-8">
        {BILLS.map(([what, who, sum, look]) => (
          <li key={what} className={`torn w-36 shrink-0 snap-start rounded-t-xl px-4 pt-4 lg:w-[8.85rem] ${look}`}>
            <p className="truncate text-sm">{who}</p><p className="mt-0.5 h-11 leading-tight font-bold">{what}</p><p className="num mt-2 border-t border-dashed border-current pt-2 text-lg font-extrabold">₹{sum}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
