import { describe, expect, it } from "vitest";
import { parseBill, findDate } from "@/lib/parse";

const fridge = `TAX INVOICE
Sharma Electronics Pvt Ltd
14, MG Road, Bengaluru 560001
GSTIN: 29ABCDE1234F1Z5
Invoice No: SE/2026/0471   Date: 14/11/2026
S.No  Description  HSN  Qty  Rate  Amount
1  Samsung Refrigerator RT28 253L  8418  1  26,990.00  26,990.00
Serial No: RT28X99120
1 year manufacturer warranty
2  LG Microwave Oven 20L  8516  1  7,490.00  7,490.00
3  Extension board 4-way  8536  2  450.00  900.00
4  Installation service  9987  1  500.00  500.00
5  Delivery charges  9965  1  300.00  300.00
Sub Total  36,180.00
CGST 9%  3,256.20
SGST 9%  3,256.20
Round off  -0.40
Grand Total  ₹42,692.00
Paid by UPI`;

describe("parseBill", () => {
  it("reads the PRD's mixed appliance invoice", () => {
    const x = parseBill(fridge);
    expect(x).toMatchObject({ merchant: "Sharma Electronics Pvt Ltd", gstin: "29ABCDE1234F1Z5", invoiceNo: "SE/2026/0471", date: "2026-11-14", tax: 651240, roundOff: -40, total: 4269200, payMethod: "UPI", issues: [] });
    expect(x.items.map((i) => [i.kind, i.qty, i.total])).toEqual([["product", 1, 2699000], ["product", 1, 749000], ["product", 2, 90000], ["service", 1, 50000], ["fee", 1, 30000]]);
    expect(x.items[0]).toMatchObject({ serial: "RT28X99120", warrantyMonths: 12, categoryId: "electronics-appliances/refrigerators" });
  });

  it("reads a restaurant bill with a service charge below the subtotal", () => {
    const x = parseBill(`Spice Garden Restaurant
Table No: 7
Date: 02-12-2026
Item  Qty  Price  Amount
Paneer Butter Masala  2  280.00  560.00
Fresh Lime Soda  2  90.00  180.00
Sub Total  740.00
Service Charge 5%  37.00
CGST 2.5%  19.43
SGST 2.5%  19.43
Round Off  0.14
Grand Total  816.00`);
    expect(x.docType).toBe("Restaurant receipt");
    expect(x.items.map((i) => i.kind)).toEqual(["food", "food", "fee"]);
    expect(x.total).toBe(81600);
    expect(x.issues).toEqual([]);
  });

  it("does not invent line items on an electricity bill", () => {
    const x = parseBill(`BESCOM
Bangalore Electricity Supply Company
Bill Date: 05/12/2026
Billing Period: 01/11/2026 to 30/11/2026
Units Consumed 182
Energy Charges 1,104.00
Fixed Charges 220.00
Amount Payable 1,390.00
Due Date: 20/12/2026`);
    expect(x).toMatchObject({ categoryId: "bills-utilities/electricity", items: [], date: "2026-12-05", dueDate: "2026-12-20", total: 139000, period: "01/11/2026 to 30/11/2026" });
  });

  it("accepts tax-inclusive (MRP) prices without a false warning", () => {
    const x = parseBill(`Fresh Supermarket
Date 03/12/2026
Item Qty Rate Amount
Amul Milk 1L  2  68.00  136.00
Aashirvaad Atta 5kg  1  265.00  265.00
Total  401.00
CGST 4.20
SGST 4.20`);
    expect(x.items.map((i) => i.description)).toEqual(["Amul Milk 1L", "Aashirvaad Atta 5kg"]);
    expect(x.total).toBe(40100);
    expect(x.issues).toEqual([]);
  });

  it("catches a ₹ sign misread as a digit", () => {
    const x = parseBill(`City Garments
Date: 03/12/2026
Item Qty Rate Amount
Shirt  1  450.00  450.00
Total  2450.00`);
    expect(x.total).toBe(45000);
    expect(x.certainty.total).toBe("guess");
    expect(x.issues).toHaveLength(1);
  });

  it("flags a bill that does not add up instead of hiding it", () => {
    const x = parseBill(`City Garments
Date: 03/12/2026
Item Qty Rate Amount
Shirt  1  450.00  450.00
Total  990.00`);
    expect(x.total).toBe(99000);
    expect(x.issues[0]).toMatch(/does not match/);
  });

  it("leaves unreadable text empty", () => {
    const x = parseBill("~~ .. \n");
    expect(x).toMatchObject({ merchant: "", date: "", total: 0, items: [] });
    expect(x.certainty.total).toBe("missing");
  });
});

describe("bills from the real world", () => {
  // Exactly what the reader sees on a real Zara Home receipt from Paris, including noise from the hand behind it.
  const zara = `ZARA HOM E
ZARA HOME - CHAMPS ELYSEES - PARIS
TELEPHONE: 01 56 59 97 10
27/05/2014 19:54                 67296
1884 008218 02            Trans: 12156
SSTVA PUN  PRIX/U      TOTAL    C
T F 2000 H   |     17,99       17,99 V
10001702 4880307025099 DESODORISANT
TF 2000 H   |      3,99        3,99 V
10002732 4880847125099 COSMETIQUES
T F 2000 H   |      3,99        3,99 V
10003695 4880447125003 ENCENS
     TF 2000 H   |      3,99        3,99 V
"     ot       10004725 4880847125099 (ISMETIQUES
aed    Total     4      29,96
pr |      EMV AXIS          EUR         29,96
a   =   Num. Carte    545143 xxx xxx 2927777
"a        S/N                90188402
e           \\   Opération Num         18840201215602
%          |   fiutorisat ton Num          A 790652
i                 Nate: 27-05-14          Heure: 19:566:4
Montant                   29,96 EUR
6600188402008218012156`;

  it("reads decimal commas, euros and names printed under the price", () => {
    const x = parseBill(zara);
    expect(x).toMatchObject({ merchant: "Zara Home", date: "2014-05-27", currency: "EUR", total: 2996, payMethod: "Card", issues: [] });
    expect(x.items.map((i) => i.total)).toEqual([1799, 399, 399, 399]);
    expect(x.items.slice(0, 3).map((i) => i.description)).toEqual(["DESODORISANT", "COSMETIQUES", "ENCENS"]);
  });

  it("never treats a card slip, barcode or phone number as money", () => {
    const x = parseBill(`Corner Shop
Operation Num 18840201215602
Barcode 8901234567890
Helpline 08041239911`);
    expect(x).toMatchObject({ total: 0, items: [] });
  });

  it("leaves Indian grouping alone", () => {
    expect(parseBill(`Croma\nDate: 01/12/2026\nItem Qty Rate Amount\nLaptop 1 1,23,456 1,23,456\nMouse 1 1,299 1,299\nTotal 1,24,755`).total).toBe(12475500);
  });

  it("prefers the total that cash and change agree with, and ignores the tax table below", () => {
    const x = parseBill(`Mini Mart
Date: 22/12/2017
Item  Qty  Price  Amount
Juice  1  2.30  2.44
Total Sales (Excluding GST)  31.03
Total GST  1.65
Rounding  0.02
Total Sales (Inclusive of GST)  32.70
CASH  40.00
Change  7.30
GST SUMMARY
Total  31.03  1.65`);
    expect(x.total).toBe(3270);
  });

  it("recovers a total whose decimal point faded", () => {
    const x = parseBill(`Fuel Station
18/03/2018
V-Power 98  86.00
Point 1.00
Rate 2.45
Total  8600
Visa  86.00`);
    expect(x.total).toBe(8600);
  });

  it("reads a name printed above its price", () => {
    const x = parseBill(`Fresh Mart
Date: 03/12/2026
Item Qty Rate Amount
BASMATI RICE 5KG
2 x 68.00  136.00
TOOR DAL
1 x 165.00  165.00
Total  301.00`);
    expect(x.items.map((i) => [i.description, i.qty, i.total])).toEqual([["BASMATI RICE 5KG", 2, 13600], ["TOOR DAL", 1, 16500]]);
    expect(x.issues).toEqual([]);
  });

  it("does not invent a total from unclear rows", () => {
    expect(parseBill(`Shop\nab 2 30.00 99.00\ncd 3 11.00 70.00`).total).toBe(0);
  });
});

it("reads dates day-first and rejects impossible ones", () => {
  expect(findDate("05/12/2026")).toBe("2026-12-05");
  expect(findDate("5th Dec 2026")).toBe("2026-12-05");
  expect(findDate("Dec 5, 2026")).toBe("2026-12-05");
  expect(findDate("31/02/2026")).toBe("");
});
