import { describe, expect, it } from "vitest";
import { parseBill } from "@/lib/parse";

const rows = (text: string) => parseBill(text).items.map((i) => [i.description, i.qty, i.total / 100]);

describe("bill layouts met before launch", () => {
  it("reads a shopping app order, with each name above its numbers", () => {
    const x = parseBill("Order Summary\nQuickCart\nOrder ID QC2210983\n28 Dec 2026, 10:02 am\nWheat Flour 5 kg\n1x₹265    ₹265\nNoodles 12 pack\n2x₹168    336\nItems total    ₹601\nDelivery charge    ₹16\nHandling charge    ₹10\nGrand total    627");
    expect([x.merchant, x.total, x.date]).toEqual(["QuickCart", 62700, "2026-12-28"]);
    expect(x.items.map((i) => [i.description, i.qty, i.total / 100])).toEqual([["Wheat Flour 5 kg", 1, 265], ["Noodles 12 pack", 2, 336], ["Delivery charge", 1, 16], ["Handling charge", 1, 10]]);
  });
  it("reads a food app order, with the price on its own line", () => {
    const x = parseBill("Order Details\nCorner Biryani\nOrder No. 7740183265\n24 Dec 2026\n1 x Chicken Biryani\n₹289\n2 x Raita\n₹80\nItem total    ₹369\nDelivery fee    ₹29\nGST    ₹18.45\nTotal paid    ₹416.45");
    expect(x.total).toBe(41645);
    expect(x.items.slice(0, 2).map((i) => [i.description, i.qty, i.total / 100])).toEqual([["Chicken Biryani", 1, 289], ["Raita", 2, 80]]);
  });
  it("leaves batch and expiry out of a medicine row", () => {
    expect(rows("CITY MEDICOS\nBill No: LM4471  Date: 30/11/2026\nMedicine    Batch  Exp  Qty    Amount\nParacetamol 650mg    B2291  08/28  15    32.50\nVitamin C Tablets    VC20  11/27  1    95.00\nNet Amount    127.50")).toEqual([["Paracetamol 650mg", 15, 32.5], ["Vitamin C Tablets", 1, 95]]);
  });
  it("takes the amount after a concession, not the total above it", () => {
    const x = parseBill("CITY DIAGNOSTICS\nBill No.: AD-55021\nBill Date: 18 Dec 2026\nTest Name    Amount\nThyroid Profile    550.00\nLipid Profile    700.00\nTotal    1,250.00\nConcession    250.00\nNet Payable    1,000.00");
    expect([x.total, x.discount]).toEqual([100000, 25000]);
  });
  it("joins a long name with the numbers printed under it", () => {
    expect(rows("Tax Invoice\nSold By :\nCity Retail Private Limited\nInvoice Number : BLR7-990213\nInvoice Date : 10.12.2026\nDescription  Qty  Total\nBluetooth Speaker Mini\n1  ₹1,270.34  1  ₹1,270.34  18%  ₹228.66  ₹1,499.00\n10W\n2  USB C Cable 2m  ₹253.39  2  ₹506.78  18%  ₹91.22  ₹598.00\nTOTAL: ₹2,097.00")).toEqual([["Bluetooth Speaker Mini 10W", 1, 1499], ["USB C Cable 2m", 2, 598]]);
  });
  it("puts back lost gaps between words, but leaves a lone brand name", () => {
    const x = parseBill("ThreadlineFashions\nINV0ICE:TF-009182\nDATE:23-NOV-2026\nITEM    QTY  MRP    DISC    NET\nMensPolo T-Shirt    2    999.00    400.00    1598.00\nNET PAYABLE    1598.00");
    expect([x.merchant, x.invoiceNo, x.items[0].description]).toEqual(["Threadline Fashions", "TF-009182", "Mens Polo T-Shirt"]);
    expect(rows("CITY GAMES\nBill No: 77\nItem    Qty    Rate    Amount\nPlayStation Pad    1    4,500.00    4,500.00\nTotal    4,500.00")[0][0]).toBe("PlayStation Pad");
  });
  it("keeps a pack size in the name when the numbers after it make the total", () => {
    expect(rows("MINI MART\nItem    Qty  Rate  Amt\nGreen Tea 25  bags    1 140.00 140.00\nCement 25 bags 350.00 8750.00\nTOTAL    8890.00")).toEqual([["Green Tea 25 bags", 1, 140], ["Cement", 25, 8750]]);
  });
  it("names who was paid on a payment screen", () => {
    expect(parseBill("Payment Successful\n₹1,250\nPaid to\nCity Tuition Classes\n12 Dec 2026, 5:20 PM\nUPI transaction ID:634511882910")).toMatchObject({ merchant: "City Tuition Classes", total: 125000, date: "2026-12-12" });
  });
});
