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
    expect(parseBill(zara.replace("(ISMETIQUES", "CISMETIQUES")).items[3].description).toBe("COSMETIQUES");
  });

  it("never treats a card slip, barcode or phone number as money", () => {
    const x = parseBill(`Corner Shop
Operation Num 18840201215602
Barcode 8901234567890
Helpline 08041239911`);
    expect(x).toMatchObject({ total: 0, items: [] });
  });

  it("never takes an operation or approval number for the amount, even with a gap in it", () => {
    for (const code of ["18840201215602", "18840201 215602", "1884020 1215602", "1 884 020", "188402.01"]) {
      const x = parseBill(`Shop\nPen  12.00\nInk  8.00\nTotal  20.00\nOperation Num ...: ${code}\nAutorisation Num: A 790652`);
      expect(x.total).toBe(2000);
      expect(x.items).toHaveLength(2);
      expect(parseBill(`Shop\nOpération Num...:  ${code}`)).toMatchObject({ total: 0, items: [] });
    }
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

describe("bills in other languages", () => {
  // Bills made up for this test. [language, currency, date, total, rows, shop, text]
  const bills: [string, string, string, number, number, string, string][] = [
    ["fr", "EUR", "2024-05-27", 1845, 3, "Boulangerie Martin", "Boulangerie Martin\n12 rue de Rivoli 75004 Paris\nDate: 27 mai 2024\nBaguette tradition  1,30 €\nFromage de chèvre  6,95 €\nTarte aux pommes  10,20 €\nTOTAL TTC  18,45 €\nEspèces  20,00\nRendu monnaie  1,55"],
    ["de", "EUR", "2024-03-14", 124050, 2, "Müller Elektronik GmbH", "Müller Elektronik GmbH\nHauptstraße 12\nDatum: 14. März 2024\nBezeichnung  Menge  Preis  Betrag\nWaschmaschine Bosch  1  1.199,00  1.199,00\nKabel 3m  2  20,75  41,50\nGesamtbetrag  1.240,50 EUR\ninkl. 19% MwSt  198,06\nKartenzahlung  1.240,50"],
    ["es", "EUR", "2024-08-05", 3370, 3, "Mercado San Juan", "Mercado San Juan\nCalle Mayor 8, Madrid\nFecha: 05/08/2024\nLeche entera  1,20\nAceite de oliva  12,50\nQueso manchego  20,00\nTOTAL A PAGAR  33,70 €\nTarjeta de crédito  33,70\nGracias"],
    ["pl", "PLN", "2024-11-03", 5647, 3, "Sklep Kowalski", "Sklep Kowalski\nul. Długa 5, Kraków\nData: 03.11.2024\nChleb żytni  6,49 A\nMasło extra  9,98 A\nKawa mielona  40,00 B\nSUMA PLN  56,47\nGotówka  60,00\nReszta  3,53"],
    ["ms", "IDR", "2024-07-12", 7800000, 3, "Rumah Makan Sederhana", "Rumah Makan Sederhana\nJl. Sudirman 20, Jakarta\nTanggal: 12 Juli 2024\nNasi Goreng  Rp 35.000\nAyam Bakar  Rp 38.000\nTeh Manis  Rp 5.000\nTotal Bayar  Rp 78.000\nTunai  Rp 100.000\nKembalian  Rp 22.000"],
    ["hi", "INR", "2024-10-25", 124500, 3, "शर्मा किराना स्टोर", "शर्मा किराना स्टोर\nफोन: 9876543210\nदिनांक: 25/10/2024\nविवरण  मात्रा  दर  राशि\nबासमती चावल  5  120.00  600.00\nसरसों तेल  3  165.00  495.00\nचीनी  3  50.00  150.00\nकुल राशि  ₹1,245.00\nनकद  1,245.00"],
    ["bn", "BDT", "2024-03-19", 56000, 2, "রহমান স্টোর", "রহমান স্টোর\nতারিখ: ১৯/০৩/২০২৪\nচাল  ৪২০.০০\nদুধ  ১৪০.০০\nসর্বমোট  ৳ ৫৬০.০০\nনগদ  ৫৬০.০০"],
    ["ar", "AED", "2024-01-15", 7350, 3, "مطعم الشام", "مطعم الشام\nالتاريخ: 15/01/2024\nشاورما دجاج  25.00\nحمص بالطحينة  18.50\nعصير برتقال  30.00\nالإجمالي  73.50 درهم\nنقدا  100.00\nالباقي  26.50"],
    ["ja", "JPY", "2024-05-27", 107800, 3, "さくらマート 新宿店", "さくらマート 新宿店\n2024年5月27日 18:42\nおにぎり鮭  ¥150\n牛乳  ¥228\n弁当セット  ¥700\n合計  ¥1,078\nお預り  ¥2,000\nお釣り  ¥922\nありがとうございました"],
    ["zh", "CNY", "2024-11-11", 8650, 3, "永辉超市", "永辉超市\n日期: 2024-11-11\n商品名称  数量  单价  金额\n牛奶  2  12.50  25.00\n面包  1  11.50  11.50\n苹果  5  10.00  50.00\n合计  86.50元\n支付宝  86.50"],
    ["ru", "RUB", "2024-05-08", 84550, 3, "Продукты у дома", "Продукты у дома\nДата: 08.05.2024\nМолоко 3,2%  95,50 руб\nХлеб ржаной  50,00 руб\nСыр российский  700,00 руб\nИТОГО К ОПЛАТЕ  845,50\nНаличными  1000,00\nСдача  154,50"],
    ["th", "THB", "2024-08-12", 28500, 2, "ร้านอาหารบ้านสวน", "ร้านอาหารบ้านสวน\nวันที่: 12/08/2567\nผัดไทยกุ้งสด  165.00\nต้มยำกุ้ง  120.00\nรวมทั้งสิ้น  285.00 บาท\nเงินสด  300.00\nเงินทอน  15.00"],
  ];
  it.each(bills)("reads a %s bill in %s", (language, currency, date, total, rows, merchant, text) => {
    const x = parseBill(text);
    expect(x).toMatchObject({ language, currency, date, total, merchant, issues: [] });
    expect(x.items).toHaveLength(rows);
  });

  it("files foreign goods in the right category but keeps their own names", () => {
    const x = parseBill(bills[1][6]);
    expect(x.items[0]).toMatchObject({ description: "Waschmaschine Bosch", categoryId: "electronics-appliances/washing-machines", kind: "product" });
  });

  it("understands German rows with a count underneath, returned bottles and tax digits", () => {
    const x = parseBill("PENNY-MARKT GmbH\n40219 Düsseldorf\nEUR\nBrot  2,49 B\nHAUTKLAR 3IN1  5,98 A\n2 Stk x 2,99\nLEERGUT EINWEG  -2,00 A\nS U M M E  6,47\nGeg. BAR  10,00\nRückgeld BAR  3,53\n18.10.2014");
    expect(x).toMatchObject({ total: 647, discount: 200, payMethod: "Cash", issues: [] });
    expect(x.items.map((i) => [i.qty, i.unitPrice, i.total])).toEqual([[1, 249, 249], [2, 299, 598]]);
  });

  it("says so when the bill does not print its currency", () => {
    const x = parseBill("Trattoria da Luigi\nData: 11/02/2024\nPizza  9,50\nVino rosso  18,00\nTOTALE COMPLESSIVO  27,50\nContanti  30,00\nResto  2,50");
    expect(x.currency).toBe("EUR");
    expect(x.issues.join()).toMatch(/our guess/);
  });

  it("does not take money handed over for the total", () => {
    expect(parseBill("Corner Shop\nBread  40.00\nMilk  30.00\nEggs  50.00\nT~t@l\nCash  500.00").total).not.toBe(50000);
  });

  it("reads American dates month first, and only those", () => {
    expect(parseBill("Green Diner\nDate: 05/07/2024\nBurger  $12.00\nTea  $8.00\nTotal  $20.00").date).toBe("2024-05-07");
    expect(parseBill("Croma\nDate: 05/07/2024\nMouse  ₹500.00\nTotal  ₹500.00").date).toBe("2024-07-05");
  });
});

describe("refunds, serial numbers, repairs and photo dates", () => {
  const credit = `Pantaloons
CREDIT NOTE
Credit Note No: CN/311  Date: 18/12/2026
Against Invoice No: PT/9921
Description  Qty  Rate  Amount
Denim Jeans  1  2199.00  2199.00
Total Refund  2199.00`;
  it("reads a credit note as money coming back", () => {
    expect(parseBill(credit)).toMatchObject({ refund: true, refundFor: "PT/9921", invoiceNo: "CN/311", total: 219900, merchant: "Pantaloons" });
  });
  it("does not take small print about refunds for a refund", () => {
    for (const line of ["No refund", "No Refund No Exchange", "Refund policy: 7 days", "Return within 7 days", "Goods once sold will not be returned", "Returns accepted with bill", "Credit Card  219.00"]) {
      expect(parseBill(`Shop\nInvoice No: AB/12\nPen  1  219.00  219.00\nTotal  219.00\n${line}`)).toMatchObject({ refund: false, invoiceNo: "AB/12", total: 21900 });
    }
  });
  it("keeps every serial number, also when the list runs on", () => {
    const x = parseBill("Shop\nDescription  Qty  Rate  Amount\nThinkPad Laptop  3  62000.00  186000.00\nSerial No: PF4A1X9K, PF4A1X9L,\nPF4A1X9M\nWarranty: 36 months\nTotal  186000.00");
    expect(x.items).toHaveLength(1);
    expect(x.items[0]).toMatchObject({ serial: "PF4A1X9K, PF4A1X9L, PF4A1X9M", warrantyMonths: 36, qty: 3 });
  });
  it("reads what a repair bill says about the fault and its warranty", () => {
    const x = parseBill("CoolCare Services\nProblem: Not cooling\nDescription  Qty  Rate  Amount\nCompressor replacement  1  5200.00  5200.00\nTotal  5200.00\nWarranty on compressor: 12 months");
    expect(x).toMatchObject({ problem: "Not cooling", repairWarranty: { months: 12, covers: "compressor" } });
  });
  it("asks to check a photo's date unless it is printed twice", () => {
    expect(parseBill("Shop\nDate: 12/12/2026\nTotal 50.00", "ocr").certainty.date).toBe("guess");
    expect(parseBill("Shop\nDate: 12/12/2026\nTotal 50.00\n12-12-26 19:20", "ocr").certainty.date).toBe("labelled");
    expect(parseBill("Shop\nDate: 12/12/2026\nTotal 50.00", "pdf-text").certainty.date).toBe("labelled");
  });
});

describe("hard bills", () => {
  const text = (rows: string, more = "") => `Shop\nInvoice No: AB/12\nDate: 10/12/2026\nDescription  Qty  Rate  Amount\n${rows}\n${more}`;
  it("keeps a smartphone row, and its three IMEI numbers", () => {
    const x = parseBill(text("Redmi Note 14 Smartphone  3  15000.00  45000.00", "IMEI: 861234050000011, 861234050000022, 861234050000033\nTotal  45000.00"));
    expect(x.items).toHaveLength(1);
    expect(x.items[0].serial.split(", ")).toHaveLength(3);
  });
  it("treats an extended warranty as something bought, not as the item above it", () => {
    const x = parseBill(text("Laptop Battery  1  4500.00  4500.00\nExtended Warranty 2 Years  1  3999.00  3999.00", "Total  8499.00"));
    expect(x.items.map((i) => [i.kind, i.total, i.warrantyMonths])).toEqual([["product", 450000, 0], ["service", 399900, 0]]);
  });
  it("reads weights, and discounts printed on the row", () => {
    const x = parseBill(text("Onion  0.375 kg  20.00  7.50\nGulab Jamun  2  80.00  10.00  150.00", "Total  157.50"));
    expect(x.items.map((i) => [i.qty, i.unitPrice, i.total, i.check])).toEqual([[0.375, 2000, 750, false], [2, 8000, 15000, false]]);
  });
  it("sees an advance only when the balance proves it", () => {
    expect(parseBill(text("Teak Sofa  1  50000.00  50000.00", "Total  50000.00\nAdvance Paid  10000.00\nBalance Due  40000.00"))).toMatchObject({ total: 5000000, paid: 1000000 });
    expect(parseBill(text("Teak Sofa  1  50000.00  50000.00", "Total  50000.00\nAdvance Paid  10000.00"))).toMatchObject({ total: 5000000, paid: 0 });
  });
  it("recognises a corrected invoice, and several bills in one file", () => {
    expect(parseBill("Croma\nREVISED TAX INVOICE\nInvoice No: CR/900-R\nThis invoice replaces Invoice No: CR/900\nTotal  7999.00")).toMatchObject({ corrects: "CR/900", invoiceNo: "CR/900-R", total: 799900 });
    expect(parseBill("Croma\nInvoice No: A/101\nPen  10.00\nTotal  10.00\nBata\nInvoice No: B/102\nShoe  20.00\nTotal  20.00").issues[0]).toMatch(/2 separate bills/);
  });
  it("reads a payment screen", () => {
    expect(parseBill("PhonePe\nPayment Successful\n20 Dec 2026, 07:42 PM\nPaid to: Kirana Corner\n₹500\nTransaction ID: T2612201942337788\nUTR: 635412889001")).toMatchObject({ total: 50000, merchant: "Kirana Corner", date: "2026-12-20", docType: "Payment" });
  });
  it("adds both halves of GST printed on one line", () => {
    expect(parseBill(text("Mixer  1  2360.00  2360.00", "Total  2360.00\nGST Summary: Taxable 2000.00 CGST 180.00 SGST 180.00"))).toMatchObject({ total: 236000, tax: 36000 });
  });
});

it("a bill without cents or a currency sign: 72.000 is seventy-two thousand", () => {
  const x = parseBill("NASI AYAM 48.000\nES KOPI SUSU 24.000\nTotal 72.000\nGoPay 72.000", "ocr");
  expect([x.total, x.currency]).toEqual([7200000, "IDR"]);
  // With cents on the bill, the point stays a point.
  expect(parseBill("Cheese 1.250 kg\nHam 2.500 kg\nTotal 12.75", "ocr").total).toBe(1275);
});

describe("the name of the shop", () => {
  const shop = (top: string) => parseBill(`${top}\nInvoice No: 1\nTea  10.00\nTotal  10.00`, "ocr").merchant;
  it("does not take the company number for a PIN code, or BHD for money", () => {
    expect(shop("77 QUICK MART S/B (400123-X)\nLOT P.T. 1200, JALAN BUNGA,")).toBe("77 Quick Mart S/B");
    expect(shop("TERANG HARDWARE SDN BHD\n400456-U\n120, JALAN MAWAR,")).toBe("Terang Hardware Sdn Bhd");
  });
  it("joins a name printed on two lines", () => expect(shop("SUNNY BOOK\nCO. (M) SDN BHD\n(Co. No. 400789-W)")).toBe("Sunny Book Co. (M) Sdn Bhd"));
  it("takes the seller, not the buyer", () => {
    expect(shop("Mira Industries\n12 Station Road, Pune\nBill To:\nAnand Enterprises Pvt Ltd")).toBe("Mira Industries");
    expect(shop("Consignee\nClearview Stores Pvt Ltd\nTara Services\nDoor No. 7, Main Road")).toBe("Tara Services");
  });
  it("prefers the name people know when it is printed again", () => {
    expect(shop("Zed Fibernet\nZenith Convergence Technologies Ltd\nPlan : Zed Storm 300 Mbps")).toBe("Zed Fibernet");
    expect(shop("lim mei hua\nMR F.I.X. (M) SDN BHD\n(CO.REG : 400321-D)")).toBe("Mr F.I.X. (M) Sdn Bhd");
  });
  it("leaves the box empty rather than take an item for the shop", () => expect(parseBill("合計金額（税込）  1,080\n品名  数量  単価  金額\nお茶  1  1,080  1,080", "ocr").merchant).toBe(""));
});
it("keeps a number in a name when the bill has no quantity column", () => {
  const x = parseBill("Sunrise Dental Clinic\nReceipt No: 2219\nTreatment / Particulars    Amount\nRoot Canal Sitting 1    1200.00\nX-Ray    500.00\nTotal    1700.00", "ocr");
  expect(x.items.map((i) => [i.description, i.qty, i.total])).toEqual([["Root Canal Sitting 1", 1, 120000], ["X-Ray", 1, 50000]]);
});
it("does not take the summing up for things bought", () => {
  const x = parseBill("CORNER HARDWARE\nLED Tube 20W    50.00\nWall Plug    7.00\nTOT QTY 2    57.00\nSUB T01    57.00\nItem Count: 2    57.00\nGST    3.42\nTotal    60.42", "ocr");
  expect(x.items.map((i) => i.description).filter((d) => /qty|sub|count|^gst/i.test(d))).toEqual([]);
});
it("keeps a line of its own when the currency stands at the end of the line above", () => {
  const x = parseBill("NEGOZIO\nLampada    99,98 EUR\n2 x 49,99 EUR\nVaso    5,00 EUR\nTOTALE    104,98 EUR", "ocr", "it");
  expect(x.items.map((i) => [i.description, i.qty, i.total])).toEqual([["Lampada", 2, 9998], ["Vaso", 1, 500]]);
});
it("finds the weighed item under a line of column names", () => {
  const x = parseBill("MARKT GMBH\nBROT 500G    1,39\nBANANEN    2\nkg  EUR/kg    EUR\n1,273    1,39    1,77\nESSIG    2    0,45\nSUMME    EUR    3,61", "ocr", "de");
  expect(x.items.map((i) => [i.description, i.qty, i.total])).toContainEqual(["BANANEN", 1.273, 177]);
});
it("stays quick on a PDF whose text is one endless line", () => {
  const start = Date.now();
  parseBill(Array(8).fill("12.50 ".repeat(2000)).join("\n"), "pdf-text");
  expect(Date.now() - start).toBeLessThan(3000);
});
describe("what the last round of new bills showed", () => {
  const items = (text: string, engine: "ocr" | "pdf-text" = "ocr", lang = "") => parseBill(text, engine, lang).items.map((i) => [i.description, i.qty, i.total]);
  it("finds the seller under a heading with two columns", () =>
    expect(parseBill("Tax Invoice\nSold By:  Shipping Address:\nEastgate Retail Pvt Ltd  Asha Rao\nHoskote 562114  Flat 2, Kochi 682020\nTOTAL:  300.00", "pdf-text").merchant).toBe("Eastgate Retail Pvt Ltd"));
  it("keeps the cylinder on a gas bill", () =>
    expect(items("SHREE GAS AGENCY\nLPG Distributor\nCash Memo No: 2-00011774\nParticulars    Qty  Rate    Amount\n14.2 Kg LPG Cylinder    1    1103.00  1103.00\nTotal Amount Rs. 1103.00")).toEqual([["14.2 Kg LPG Cylinder", 1, 110300]]));
  it("reads a quantity printed over its row", () =>
    expect(items("Backhaus\nBrot    5,20 B\n6 x 0,90\nBrezel    5,40 B\n3 x 3,20\nKuchen    9,60 B\nSUMME EUR    20,20", "ocr", "de")).toEqual([["Brot", 1, 520], ["Brezel", 6, 540], ["Kuchen", 3, 960]]));
  it("tells quantities from serial numbers at the start of the rows", () => {
    expect(items("Green Cafe\n2 Soup    17.00\n2 Pasta    37.80\n1 Water    4.10\nTotal    58.90")).toEqual([["Soup", 2, 1700], ["Pasta", 2, 3780], ["Water", 1, 410]]);
    expect(items("Green Cafe\n1 Soup    17.00\n2 Pasta    37.80\n3 Water    4.20\nTotal    59.00").map((i) => i[1])).toEqual([1, 1, 1]);
  });
  it("keeps a name whose words were read with a gap", () =>
    expect(items("Glow Salon\nService    Qty    Amt\nHair Cut    1  600.00\nHair  Spa    1  900.00\nSubtotal    1500.00\nTotal    1500.00")).toEqual([["Hair Cut", 1, 60000], ["Hair Spa", 1, 90000]]));
  it("takes a tax row for tax, not for something bought", () => {
    const x = parseBill("Quickcabs\n17 Nov 2026\nTrip ID CRN581209\nRide Fare    389.14\nAccess Fee    28.00\nTaxes (GST 5%)    20.86\nTotal Bill    Rs 438.00", "ocr");
    expect([x.items.length, x.tax, x.total, x.invoiceNo, x.issues]).toEqual([2, 2086, 43800, "CRN581209", []]);
  });
  it("does not sell the vehicle, the policy holder or the gross amount", () => {
    expect(items("Mall Parking\nTicket No: T-551\nVehicle: UP16 CB 9021\nAmount Paid: Rs 120.00")).toEqual([]);
    expect(items("Mega Hypermarket\nItem    Qty  Rate    Amount\nRice    1  389.00    389.00\nOil    3  159.00    477.00\nGross    866.00\nDiscount    -66.00\nNET TOTAL    800.00").length).toBe(2);
  });
  it("trusts the printed code over one stray sign, and keeps the dates we eat", () => {
    const x = parseBill("Noor Mini Mart\nItem    Qty Price Total\nBread    3  5.00 15.00\nDates Premium    1 42.00 42.00\nWater € 6x1.5L    1 19.00 19.00\nTOTAL AED    76.00", "ocr");
    expect([x.currency, x.items.length]).toEqual(["AED", 3]);
  });
  it("reads a code stuck to the word total, and asks when only the city is known", () => {
    expect(parseBill("Rose Restaurant\nDeira, Dubai\nHummus    40.00\nVAT 5%    2.00\nTOTALAED    42.00", "ocr").currency).toBe("AED");
    const x = parseBill("Rose Restaurant\nDeira, Dubai\nHummus    40.00\nTotal    40.00", "ocr");
    expect([x.currency, x.issues.some((i) => /our guess/.test(i))]).toEqual(["AED", true]);
  });
  it("gives a warranty only to the thing it names", () => {
    const x = parseBill("City Electronics\nItem    Qty    Rate    Amount\nRefrigerator 265L    1    29500.00    29500.00\nVoltage Stabilizer    1    2490.00    2490.00\nTotal    31990.00\nWarranty 1 Year on refrigerator", "ocr");
    expect(x.items.map((i) => i.warrantyMonths)).toEqual([12, 0]);
  });
});
