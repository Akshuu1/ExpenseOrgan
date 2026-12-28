import Link from "next/link";
import { Logo } from "@/components/shell";
import { BRAND } from "@/lib/brand";

const FAQ = [
  ["Do I need an account?", "No. Open the app and start. Your records are saved in the browser you are using."],
  ["Where do my bills go?", "Nowhere. A bill is read on your own phone or computer, and the original stays there. There is no server that receives it."],
  ["What if it reads something wrong?", "You see the original next to what was read, and you confirm before it is saved. If the rows do not add up to the total, it tells you."],
  ["Does it work on handwritten bills?", "Not well. Attach the photo and type in the amount. Printed bills and PDFs work best."],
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

      <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:px-8 sm:py-28">
        <h2 className="max-w-[18ch] text-4xl sm:text-5xl">Upload it. Check it. Done.</h2>
        <div className="mt-12 grid gap-10 md:grid-cols-3">
          {[["Upload any bill", "A PDF from email, a photo of a paper receipt, or a bill shared from WhatsApp on Android."], ["Check what was read", "Shop, date, total and every item, side by side with the original. Anything unsure is marked."], ["Find it in seconds", "Search “electricity bills from October” or “purchases above 5000” and open the original."]].map(([t, d]) => <div key={t}><h3 className="text-2xl">{t}</h3><p className="mt-2 text-lg text-soft">{d}</p></div>)}
        </div>
      </section>

      <section className="bg-pink text-on-pink">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-2">
          <h2 className="text-4xl sm:text-5xl">A fridge gets a history. A sandwich does not.</h2>
          <div className="space-y-5 text-lg">
            <p>Most bills are just spending: dinner, fuel, electricity. They are saved, sorted and counted, and that is all.</p>
            <p>For the few things worth looking after, tick “Track as a product I own”. The fridge gets its own page with the bill, warranty, repairs, servicing and what it has cost you so far.</p>
            <p>You hear about the warranty 30 days before it ends, while there is still time to use it.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-end gap-x-16 gap-y-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
        <div>
          <h2 className="max-w-[20ch] text-4xl sm:text-5xl">See the month without doing the sums</h2>
          <p className="mt-5 max-w-[62ch] text-lg text-soft">Spending by category, shop, month and payment method. One supermarket bill with vegetables and a T-shirt is split between the two. Refunds are taken off. Rent and subscriptions show up before they are due, and nothing is marked paid until you say so. Export to PDF, Excel or CSV.</p>
        </div>
        <figure>
          <ul className="num space-y-4">
            {[["Home & living", 22000], ["Shopping & fashion", 4880], ["Grocery & household", 2140], ["Bills & utilities", 2333], ["Food & dining", 1640]].sort((a, b) => Number(b[1]) - Number(a[1])).map(([n, v]) => (
              <li key={n}><span className="flex justify-between text-lg"><b className="font-semibold">{n}</b><span>₹{Number(v).toLocaleString("en-IN")}</span></span><span className="mt-1 block h-4 rounded-r-[4px] bg-blue" style={{ width: `${(Number(v) / 22000) * 100}%` }} /></li>
            ))}
          </ul>
          <figcaption className="mt-4 text-soft">A sample month</figcaption>
        </figure>
      </section>

      <section className="bg-yellow text-on-yellow">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-2">
          <h2 className="text-4xl sm:text-5xl">Your bills stay with you</h2>
          <div className="space-y-5 text-lg">
            <p>A bill can show your address, your medicines and your habits. So {BRAND} reads it on your device and keeps it there. No upload, no account, no tracking.</p>
            <p>You can take everything out as a backup file, or delete it all, whenever you like.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <h2 className="text-4xl">Pricing</h2>
          <p className="mt-4 text-lg">Free while we test it. Everything on this page that is not marked “not yet” is included.</p>
          <p className="mt-3 text-lg text-soft">A paid plan may come later for syncing and family sharing. Your own data on your own device will not be locked behind it.</p>
          <Link href="/home" className="btn btn-main mt-7 min-h-13 px-6 text-lg">Get started</Link>
        </div>
        <div>
          <h2 className="text-4xl">Questions</h2>
          <div className="rows mt-4">{FAQ.map(([q, a]) => <details key={q}><summary className="flex min-h-14 items-center text-lg font-semibold">{q}</summary><p className="max-w-[62ch] pb-5 text-lg text-soft">{a}</p></details>)}</div>
        </div>
      </section>
      <footer className="on-field bg-field text-on-field"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8"><Logo /><p className="text-field-soft">Every bill deserves a record.</p></div></footer>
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
      <div className="copy-b absolute top-[24%] right-[5%] w-[64%] rounded-lg bg-[#ffcfe0] p-5 text-[#4a0a26] shadow-[0_18px_40px_rgb(8_12_60/0.35)]">
        <div className="ml-[34%]"><p className="text-lg font-bold">Refrigerator 253L</p><p>Cost so far</p><p className="num text-2xl font-extrabold">₹29,790</p></div>
        <div className="mt-3 mb-2 ml-[34%] space-y-1 border-t border-dashed border-current pt-3 text-[0.95rem]"><p>Bought 14 Nov</p><p>Gas refill, ₹2,800</p></div>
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
