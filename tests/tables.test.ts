import { describe, expect, it } from "vitest";
import { boxesFrom, fixDigits, rowsOf, smallestBox } from "@/lib/paddle";
import { lastTimes } from "@/lib/dates";
import { findPartDate, parseBill } from "@/lib/parse";
import { fixLabels } from "@/lib/spelling";

const rows = (text: string) => parseBill(text).items.map((i) => [i.description, i.qty, i.unitPrice / 100, i.total / 100]);

describe("tax invoices with a ruled table", () => {
  const top = "Tax Invoice    Original /Duplicate Bill\nGSTIN : 07ABCDE1234XXXX\nMORNING ENTERPRISE\nBill To    # Inv. No. :    Inv-5\nName :  R Gupta    Inv. Date :    10-01-25\nState  Delhi - 07    Payment Mode :  UPI\n";
  const foot = "Sub-Total:  9    1280  153.60    1433.60\nBank Name :  STATE BANK    CGST Amt :    76.80\nBranch :  Delhi    SGST Amt :    76.80\nAccount No :  20412XXXX05    IGST Amt :\nIFSC Cocde :  SBIN003XXXX    Freight Packing Charges :\nUPI ID :  yourid@upi    Round off :    0.40\nInvoice Total in Word    Total Amount :    1434.00\n3. Our risk & responsibility ceases after the delivery of goods.";
  it("reads every column, and nothing from the address, bank details or small print", () => {
    const x = parseBill(`${top}Sr  Goods & Service Discription    HSN  Quantity  Rate  Taxable    GST    Total\n1  Best Ball Pen    1495  2 Nos  10.00  20.00  12%  2.40  22.40\n2  Leather Folder    1258  2 Box  630.00  1260.00  12%  151.20  1,411.20\n${foot}`);
    expect(x.items.map((i) => [i.description, i.qty, i.unit, i.unitPrice, i.tax, i.total])).toEqual([["Best Ball Pen", 2, "nos", 1000, 240, 2240], ["Leather Folder", 2, "box", 63000, 15120, 141120]]);
    expect(x).toMatchObject({ merchant: "Morning Enterprise", invoiceNo: "Inv-5", date: "2025-01-10", gstin: "07ABCDE1234XXXX", tax: 15360, subtotal: 128000, roundOff: 40, total: 143400, payMethod: "UPI", issues: [] });
  });
  it("puts back points the camera lost, when the sums prove them", () => {
    expect(rows(`${top}Sr| Goods & Service Discription    HSN   Quantity   Rate   Taxable   w | Am   Total\n1 Best Ball Pen     1495 | 2Nos | 12000 | 2000 | 12% 240 | 2240\n3 | Leather Folder     1258    2 Box    63000 | 126000 | 1g, 151.20   1,411.20\n${foot}`)).toEqual([["Best Ball Pen", 2, 10, 22.4], ["Leather Folder", 2, 630, 1411.2]]);
  });
  it("copes with other column orders, discounts and two halves of tax", () => {
    const h = "Shop\nDate: 01/02/2026\n";
    expect(rows(`${h}#  Item name  HSN  Qty  Unit  Price/Unit  Discount  GST  Amount\n1  Basmati Rice  1006  5  Bag  ₹1,240.00  ₹ 124.00 (2%)  ₹ 303.80 (5%)  ₹6,379.80\nTotal  ₹6,379.80`)).toEqual([["Basmati Rice", 5, 1240, 6379.8]]);
    expect(rows(`${h}Sr  Product Description  Rate  Qty  Taxable Amt  GST %  GST Amt  Net Amount\n1.  Office Chair  3650.00  4  14600.00  18%  2628.00  17228.00\nInvoice Total  17228.00`)).toEqual([["Office Chair", 4, 3650, 17228]]);
    expect(rows(`${h}S.No  Particulars  HSN  Qty  Rate  Taxable Value  CGST  SGST  Total\n1  Stapler  8472  3  145.00  435.00  9  39.15  9  39.15  513.30\nGrand Total  513.30`)).toEqual([["Stapler", 3, 145, 513.3]]);
  });
});

describe("handwritten bills", () => {
  it("trusts the numbers only when rows and total prove each other", () => {
    const x = parseBill("23ABCDE1234F1Z5    998 AB 12\n240\n168  400  67200\n2    65  600  39000\n4196  784\n106984\nSGST  %\n106984");
    expect(x.items.map((i) => [i.qty, i.unitPrice / 100, i.total / 100])).toEqual([[168, 400, 67200], [65, 600, 39000], [4, 196, 784]]);
    expect([x.total, x.currency]).toEqual([10698400, "INR"]);
    expect(x.issues.join()).toMatch(/names could not be read/);
    expect(parseBill("168  400  67200\n65  600  39000\n106985").total).toBe(0);
  });
  it("keeps the names that could be read, and asks for the one that could not", () => {
    const x = parseBill("23ABCDE1234F1Z5\nलेबर पेमेंट  168  400  67200\n2  मिस्त्री    65  600  39000\n817 922    4196  784\nयोग    106984\nकुल योग-  106984");
    expect(x.items.map((i) => [i.description, i.qty, i.unitPrice / 100, i.total / 100])).toEqual([["लेबर पेमेंट", 168, 400, 67200], ["मिस्त्री", 65, 600, 39000], ["Item 3 (name not clear)", 4, 196, 784]]);
    expect(x.issues.join()).toMatch(/Some item names could not be read/);
  });
});

describe("dates and bill numbers on Hindi bills", () => {
  const rest = "लेबर  168  400  67200\nमिस्त्री  65  600  39000\nकुल योग  106200";
  it("reads the number after क्रमांक, even when the heading was misread", () => {
    expect(parseBill(`${fixLabels("कूमांकः    240")}\n${rest}`, "ocr").invoiceNo).toBe("240");
    expect(fixLabels("कमाल 12")).toBe("कमाल 12");
  });
  it("never invents a year that is cut off", () => {
    const x = parseBill(`22:05105/2\n${rest}`, "ocr");
    expect([x.date, x.dayMonth]).toEqual(["", "05-05"]);
    expect(x.issues.join()).toMatch(/year of the date/);
    expect(parseBill(`05105/25\n${rest}`, "ocr")).toMatchObject({ date: "2025-05-05", certainty: { date: "guess" } });
    for (const l of ["12/2026", "9876543210/2", "5-10 kg", "45.00 / 2", "32/05/2", "10/13/2"]) expect(findPartDate(l), l).toBeNull();
  });
  it("offers only years that have been", () => {
    expect(lastTimes("05-05", "2026-12-29")).toEqual(["2026-05-05", "2025-05-05", "2024-05-05"]);
    expect(lastTimes("12-31", "2026-12-29")[0]).toBe("2025-12-31");
    expect(lastTimes("02-29", "2026-12-29")).toEqual(["2024-02-29", "2020-02-29", "2016-02-29"]);
  });
});

describe("PaddleOCR helpers", () => {
  it("finds a turned box and keeps two words apart", () => {
    const b = smallestBox([{ x: 0, y: 0 }, { x: 80, y: 60 }, { x: 74, y: 68 }, { x: -6, y: 8 }]);
    expect([Math.round(b.w), Math.round(b.h), Math.round((b.angle * 180) / Math.PI)]).toEqual([101, 11, 37]);
    const map = new Float32Array(100 * 20);
    for (let y = 5; y < 12; y++) for (let x = 5; x < 95; x++) if (x < 40 || x > 55) map[y * 100 + x] = 0.9;
    expect(boxesFrom(map, 100, 20)).toHaveLength(2);
  });
  it("puts a crooked page back into lines", () => {
    const p = (text: string, x: number, y: number) => ({ text, x, y: y + x * 0.03, w: 90, h: 20, angle: 0.03, sure: 1 });
    expect(rowsOf([p("₹20.00", 900, 100), p("Milk", 60, 100), p("Bread", 60, 128), p("₹45.00", 900, 128)]).map((r) => r.text)).toEqual(["Milk    ₹20.00", "Bread    ₹45.00"]);
    expect([fixDigits("39 o00"), fixDigits("ぎ95.00"), fixDigits("10 000"), fixDigits("Do")]).toEqual(["39000", "₹95.00", "10 000", "Do"]);
  });
});
