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

it("reads dates day-first and rejects impossible ones", () => {
  expect(findDate("05/12/2026")).toBe("2026-12-05");
  expect(findDate("5th Dec 2026")).toBe("2026-12-05");
  expect(findDate("Dec 5, 2026")).toBe("2026-12-05");
  expect(findDate("31/02/2026")).toBe("");
});
