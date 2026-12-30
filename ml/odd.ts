// Made-up bills with no fixed structure, for ml/examples.ts. The right total is known because we chose it.
export function oddBills(n: number, seed: number) {
  let s = seed; const R = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const P = <T,>(a: T[]) => a[Math.floor(R() * a.length)], I = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), C = (p: number) => R() < p;
  const NAMES = "Aloo Paratha|Chai|Milk 500ml|Haircut|Shirt cotton|LED Bulb 9W|Notebook A4|Petrol|Paracetamol 650|Cake half kg|Screen guard|Tyre puncture|Rice 5kg|Jeans blue|दूध|चाय|Burger combo|Coffee latte|Sabun|Blouse stitching|Mixer repair|Room rent|Bus ticket|Parking|Mobile cover|Photo print|Lemon soda|Dosa masala|Paint 1L|Cement bag|Kurta|Onion|Tomato|Shampoo|Pan tostado|Café con leche|Brot|Nasi goreng|Teh manis".split("|");
  const SHOPS = "Sharma Kirana|Gupta Medical|Blue Cafe|New Tailors|Star Mobile|City Parking|Royal Salon|Om Sweets|Casa Pepe|Backstube Nord|Warung Sari|Raj Hardware|Lucky Garage|Fresh Mart|QuickPrint".split("|");
  const TOT = "Total|TOTAL|Grand Total|Net Amount|Amount Payable|Bill Amt|Total Amt|To Pay|Net Payable|कुल|कुल राशि|Kul|Hisab|Total hua|Amount Due|You Pay|TOTAL DUE|Final|Payable|Importe Total|Total a pagar|Gesamt|Summe|Jumlah|Total Bayar|Sum|Bill total".split("|"), PAID = "Cash|Cash given|UPI|Paid by GPay|Card|Efectivo|Bar|Tunai|Received".split("|"), CH = "Change|Balance returned|Cambio|Kembali|Return".split("|"), TAX = "GST 5%|Tax|CGST+SGST|VAT|IVA|MwSt|Service".split("|"), DIS = "Discount|Less|Off|Offer|Coupon|छूट".split("|"), SUB = "Subtotal|Sub Total|Items total|MRP Total|Gross".split("|");
  type Item = { n: string; q: number; r: number; a: number };
  const out: { id: string; set: string; shop: string; language: string; real: boolean; hint: string; total: number; text: string }[] = [];
  for (let k = 0; k < n; k++) {
    const dec = C(0.55), sign = P(["", "", "₹", "Rs.", "Rs ", "$", "€", "INR "]), tail = !sign && C(0.25) ? "/-" : "", money = (v: number) => { let t = dec ? (v / 100).toFixed(2) : String(Math.round(v / 100)); if (C(0.7)) { const [a, b] = t.split("."); t = a.replace(/\B(?=(\d{3})+$)/g, ",") + (b ? "." + b : ""); } return t; };
    const m = (v: number, near = C(0.6)) => (near ? sign : "") + money(v) + tail; const sep = () => P(["  ", "    ", " - ", ": ", " = ", " .... ", "\n", " "]);
    const items = Array.from({ length: I(1, 7) }, () => { const q = C(0.6) ? 1 : I(2, 5), r = I(8, C(0.15) ? 9000 : 700) * 100 + (dec && C(0.5) ? P([50, 25, 99, 75, 49]) : 0); return { n: P(NAMES), q, r, a: q * r }; });
    const sub = items.reduce((a, x) => a + x.a, 0), rnd = (v: number) => (dec ? v : Math.round(v / 100) * 100), d = C(0.35) ? rnd(Math.round(sub * P([0.05, 0.1, 0.2]))) : 0, t = C(0.4) ? rnd(Math.round((sub - d) * P([0.05, 0.12, 0.18]))) : 0, total = sub - d + t; if (total < 500) { k--; continue; }
    const given = C(0.35) ? Math.ceil(total / 10000) * 10000 + P([0, 0, 10000]) : 0, id = `${P(["No", "Bill", "Inv", "#", "Token", "Order"])} ${I(3, 98765)}`, date = `${I(1, 28)}${P(["/", "-", "."])}${I(1, 12)}${P(["/", "-", "."])}${P(["2025", "26", "2026"])}`;
    const line = (x: Item) => P([`${x.n}${sep().replace("\n", "  ")}${x.q > 1 ? `${x.q} x ${m(x.r)}    ` : ""}${m(x.a)}`, `${m(x.a)}    ${x.n}${x.q > 1 ? ` x${x.q}` : ""}`, `${x.q}  ${x.n}    ${m(x.a)}`, `${x.n}\n${x.q} x ${m(x.r)}    ${m(x.a)}`, `${x.n} ${x.q}pc ${m(x.a)}`]);
    const style = I(0, 7), L = (l: string, v: number) => l + sep() + m(v); let lines: string[] = []; const label = P(TOT);
    const head = [P(SHOPS), ...(C(0.7) ? [date] : []), ...(C(0.6) ? [id] : []), ...(C(0.4) ? [`Ph ${I(70000, 99999)}${I(10000, 99999)}`] : [])];
    const sums = [...(d || t ? (C(0.8) ? [L(P(SUB), sub)] : []) : []), ...(d ? [L(P(DIS), d)] : []), ...(t ? [L(P(TAX), t)] : [])], pay = given ? [L(P(PAID), given), ...(given > total ? [L(P(CH), given - total)] : [])] : C(0.3) ? [L(P(PAID), total)] : [];
    if (style === 0) lines = [...head, `${items.map((x) => `${x.n} ${m(x.a)}`).join(", ")}`, ...sums, `${label} ${m(total)}`, ...pay];
    else if (style === 1) lines = [...head, L(label, total), ...items.map(line), ...sums, ...pay];
    else if (style === 2) lines = [...head, ...items.map(line), ...sums, `${m(total)}  ${label}`, ...pay];
    else if (style === 3) lines = [`${P(["hi", "bhai", "hello ji", "Dear customer"])} ${P(["aaj ka hisab", "your bill", "order details"])}`, ...head, ...items.map((x) => `${x.n} ka ${m(x.a)}`), ...sums, `${P(["total", "kul", "total bill"])} ${m(total)} ${P(["hua", "only", "please pay", "bhej do", ""])}`, ...(C(0.3) ? [P(["thank you", "dhanyavaad", "gpay kar dena"])] : [])];
    else if (style === 4) lines = [...head, ...items.map(line), ...sums, "-----", m(total, true), ...pay]; // no word for the total
    else if (style === 5) lines = [...head, ...items.map(line), ...sums.flatMap((x) => x.split(/ {2,}/)), label, m(total, true), ...pay];
    else if (style === 6) { const x = items[0]; const v = x.a; lines = [...head, `${P(["Fare", "Parking fee", "Toll", "Ticket price", "Amount", "Entry fee"])}${sep().replace("\n", " ")}${(sign || "Rs ") + money(v)}`, `${P(["Vehicle", "Seat", "Slot", "Lane"])} ${I(1, 9999)}`, P(["Valid for 1 day", "Not transferable", "Keep safe"])]; out.push({ id: `odd-${k}`, set: "odd", shop: `s${k}`, language: "en", real: false, hint: "", total: v / 100, text: lines.join("\n") }); continue; }
    else lines = [...pay.slice(0, 1), ...head, ...items.map(line), ...sums, L(label, total), `${P(["Items", "Qty", "Pcs"])} ${items.reduce((a, x) => a + x.q, 0)}`, ...(C(0.5) ? [`You saved ${m(d || 1000)}`] : [])];
    let text = lines.join("\n"); if (C(0.25)) text = text.replace(/[oO](?=[a-z])/g, (c) => (C(0.15) ? "0" : c)).replace(/l(?=[a-z])/g, (c) => (C(0.15) ? "1" : c));
    out.push({ id: `odd-${k}`, set: "odd", shop: `s${k}`, language: "en", real: false, hint: "", total: total / 100, text });
  }
  return out;
}
