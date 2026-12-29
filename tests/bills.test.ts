import { describe, expect, it } from "vitest";
import { classifyItem } from "@/lib/categories";
import { parseBill } from "@/lib/parse";

const rows = (x: ReturnType<typeof parseBill>) => x.items.map((i) => [i.description, i.qty, i.unitPrice / 100, i.total / 100]);

describe("bills that once went wrong", () => {
  it("takes the amount on a petrol slip, not the rate plus the litres", () => {
    const x = parseBill("Indian Oil\nSHIVAM FUEL POINT\nNH-48, Manesar\nReceipt No : 004871\nPump No : 03 Nozzle : 2\nProduct : PETROL\nRate(Rs/L): 97.24\nVolume(L): 22.11\nAmount(Rs) : 2150.00\nDate : 19/10/26 Time : 09:14\nMode : CARD");
    expect(x).toMatchObject({ total: 215000, items: [], merchant: "Shivam Fuel Point", invoiceNo: "004871", date: "2026-10-19", categoryId: "transport-vehicles/fuel" });
  });

  it("reads 1 x 290 as one dish, and a date with the time stuck to it", () => {
    const x = parseBill("Spice Garden\nFamily Restaurant\nBill No:R/5521  Table:7\n13-Dec-202621:07  Covers:3\nItem    Qty  Price  Total\nPaneer Tikka    1    290  290.00\nButter Naan    4    55  220.00\nSub Total    510.00\nCGST2.5%    12.75\nSGST2.5%    12.75\nGrand Total    535.50");
    expect(rows(x)).toEqual([["Paneer Tikka", 1, 290, 290], ["Butter Naan", 4, 55, 220]]);
    expect(x).toMatchObject({ merchant: "Spice Garden", date: "2026-12-13", tax: 2550, total: 53550 });
  });

  it("does not take an expiry date for a quantity", () => {
    const x = parseBill("APOLLO MEDICALS\nInvoice No: AP/11830    Date: 02-12-2026\nSn  Description    Batch  Exp  Qty  MRP    Amount\n1  Dolo 650 Tab    DL2291  08/28  2    31.00  62.00\n2  Benadryl Syrup 150ml  BN77    05/27  1    135.00  135.00\nNet Amount: Rs. 197.00");
    expect(rows(x)).toEqual([["Dolo 650 Tab", 2, 31, 62], ["Benadryl Syrup 150ml", 1, 135, 135]]);
  });

  it("keeps a name that runs over several lines, and uses the invoice's own number and date", () => {
    const x = parseBill("Tax Invoice\nSold By : Acme Retail Private Ltd\nOrder Number: 408-1123344  Invoice Number : DEL5-884213\nOrder Date: 16.12.2026  Invoice Date : 18.12.2026\nSl.  Description  Unit Price  Qty  Net Amount  Tax Rate  Tax Amount  Total Amount\n1  Prestige  ₹1,100.85  1  ₹1,100.85  18%  ₹198.15  ₹1,299.00\nElectric\nKettle 1.5L\n2  Mobile Cover  ₹168.64  1  ₹168.64  18%  ₹30.36  ₹199.00\nRedmi 13\nTOTAL:  ₹228.51  ₹1,498.00", "pdf-text");
    expect(x.items.map((i) => i.description)).toEqual(["Prestige Electric Kettle 1.5L", "Mobile Cover Redmi 13"]);
    expect(x).toMatchObject({ invoiceNo: "DEL5-884213", date: "2026-12-18", total: 149800 });
  });

  it("does not list the count of items as an item, and finds the number of a bill book", () => {
    const x = parseBill("Verma General Store\nKanpur\nNo.146    Date 10/12/2026\nParticulars    Qty  Rate    Amount\nBucket    2    180.00    360.00\nMop    1    250.00    250.00\nItems: 2 Qty: 3\nTotal    610.00");
    expect(x.invoiceNo).toBe("146");
    expect(x.items).toHaveLength(2);
  });

  it("reads a short Hindi bill number, and prefers no date to a doubtful one", () => {
    const rest = "विवरण    मात्रा    दर    कीमत\nसीमेंट    10    420    4200\nसरिया    50    65    3250\nयोग 7450";
    expect(parseBill(`राम हार्डवेयर\nक्रमांक 57    दिनांक 22/06/2026\n${rest}`)).toMatchObject({ invoiceNo: "57", date: "2026-06-22", total: 745000 });
    expect(parseBill(`राम हार्डवेयर\nक्रमांक 57    दिनांक ।4/1/2026\n${rest}`).date).toBe("");
  });

  it("files hospitals and schools by their name, and never owns a charge", () => {
    expect(parseBill("City Care Hospital\nBill No : OPB-7741\nParticulars    Amount\nRoom Day Care    3300.00\nTotal Amount    3300.00").categoryId).toBe("health-personal-care/medical");
    expect(parseBill("Delhi Modern Public School\nFEE RECEIPT\nReceipt No : 2026/0341\nFee Head    Amount\nActivity    2000.00\nTotal Paid    2000.00").categoryId).toBe("education/school-fees");
    expect(classifyItem("Making Charges", "shopping-fashion/jewellery").kind).not.toBe("product");
  });
});
