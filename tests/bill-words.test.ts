import { describe, expect, it } from "vitest";
import { classifyBill, classifyItem } from "@/lib/categories";
import { modelWith } from "@/lib/training";
import { parseBill } from "@/lib/parse";

const read = (text: string) => { const x = parseBill(text, "pdf-text"); return { shop: x.merchant, total: x.total / 100, items: x.items.map((i) => [i.description, i.qty, i.total / 100]) }; };

describe("names that look like something else", () => {
  it("does not sell a shop whose name ends in a number", () => {
    for (const shop of ["Fresh Mart 13", "Studio 11", "Cafe 99", "Hotel Taj 5"])
      expect(read(`${shop}\nTAX INVOICE\nInvoice No: KL-113\nDate: 05.11.2026\nBread    73.00\nMilk    79.00\nGrand Total    152.00`)).toEqual({ shop, total: 152, items: [["Bread", 1, 73], ["Milk", 1, 79]] });
  });
  it("leaves counters, tokens and addresses out of the rows", () => {
    expect(read("Tea Post\n45 Station Road 2\nDate: 05/11/2026\nCounter 3\nToken No 45\nTable No: 12    Covers: 4\nTea    20.00\nTotal    20.00").items).toEqual([["Tea", 1, 20]]);
  });
  it("reads shops named with the words of a bill", () => {
    for (const shop of ["Total Fitness Gym", "The Date Factory", "Shop No 1 Bakery", "No.1 Sweets", "Cash & Carry Traders", "Welcome Restaurant", "K&T", "MR.B.I.G"])
      expect(read(`${shop}\n12, MG Road, Pune 411001\nBill No: 4471\nDate: 05/11/2026\nBread    73.00\nTotal    73.00`).shop).toBe(shop);
  });
  it("reads things named with the words of a bill", () => {
    const names = ["Total Care Shampoo", "Date Syrup", "Cash Box", "Invoice Book", "Tax Guide Book", "Discount Coupon Book", "Change Purse", "Thank You Card"];
    const x = parseBill(`Bata\nBill No: 4471\nDate: 05/11/2026\nItem    Qty    Rate    Amount\n${names.map((n, i) => `${n}    2    ${i + 10}.00    ${2 * (i + 10)}.00`).join("\n")}\nSub Total    216.00\nDiscount    16.00\nGrand Total    200.00`, "pdf-text");
    expect(x.items.map((i) => i.description)).toEqual(names);
    expect([x.total, x.discount, x.tax]).toEqual([20000, 1600, 0]);
    expect(read("Net Cafe\nDate: 05/11/2026\nTotal Care Shampoo    881.53\nTotal Amount    881.53\nLess Discount    88.15\nTOTAL    793.38")).toEqual({ shop: "Net Cafe", total: 793.38, items: [["Total Care Shampoo", 1, 881.53]] });
  });
  it("still takes real labels for labels", () => {
    const x = parseBill("Bata\nDate: 05/11/2026\nShoes    1,000.00\nDiwali Discount    100.00\nService Charge    50.00\nTotal    950.00", "pdf-text");
    expect([x.total, x.discount, x.items.map((i) => i.description)]).toEqual([95000, 10000, ["Shoes", "Service Charge"]]);
  });
  it("keeps the number of a name out of the quantity", () => {
    expect(read("Apollo\nDate: 05/11/2026\nItem    Qty    Rate    Amount\nDolo 650    3    100    300\nJeans 32    1    240    240\n5 Star Chocolate    2    10    20\n7UP 2L    1    90    90\nTotal    650").items).toEqual([["Dolo 650", 3, 300], ["Jeans 32", 1, 240], ["5 Star Chocolate", 2, 20], ["7UP 2L", 1, 90]]);
    expect(read("Apollo\nDate: 05/11/2026\nChicken 65    240.00\nRoti    30.00\nTotal    270.00").items).toEqual([["Chicken 65", 1, 240], ["Roti", 1, 30]]);
    expect(read("Apollo\nDate: 05/11/2026\nItem Qty Rate Amount\nDolo 650 3 100.00 300.00\nGobi 65 1 120.00 120.00\nTotal 420.00").items).toEqual([["Dolo 650", 3, 300], ["Gobi 65", 1, 120]]);
  });
  it("reads a count written with an x, before or after the name", () => {
    expect(read("Chai Point\nDate: 05/11/2026\n2 x Coke 300    80.00\n3 x Roti    45.00\nTotal    125.00").items).toEqual([["Coke 300", 2, 80], ["Roti", 3, 45]]);
    expect(read("Chai Point\nDate: 05/11/2026\nCoke 300 x 2    80.00\nRoti x 3    45.00\nTotal    125.00").items).toEqual([["Coke 300", 2, 80], ["Roti", 3, 45]]);
  });
  it("keeps a count written in Japanese or Korean as the quantity", () => {
    const x = parseBill("さくらマート\n2026-10-30\n緑茶500ml 3個    414\n牛乳1L    248\n合計    662", "ocr");
    expect(x.items.map((i) => [i.description, i.qty, i.total / 100])).toEqual([["緑茶500ml", 3, 414], ["牛乳1L", 1, 248]]);
  });
  it("reads a table drawn with bars, and names above their numbers", () => {
    expect(read("Bata\nDate: 05/11/2026\n| Item | Qty | Rate | Amount |\n| Tax File Folder | 2 | 50.00 | 100.00 |\n| Belt | 1 | 300.00 | 300.00 |\nTotal    400.00").items).toEqual([["Tax File Folder", 2, 100], ["Belt", 1, 300]]);
    expect(read("PETAL SDN BHD\nDate: 05/11/2026\nPAPER BUNCH - RED\n12 pcs @ 18.90    226.80 SR\nCash Box\n1 @ 50.00    50.00\nTotal    276.80").items).toEqual([["PAPER BUNCH - RED", 12, 226.8], ["Cash Box", 1, 50]]);
  });
  it("tells a price in whole rupees from a quantity", () => {
    expect(read("Bata\nDate: 05/11/2026\nItem    Qty    MRP    Disc    Net\nBelt    1    1486.00    5.00    1481.00\nTie    2    150.00    10.00    290.00\nTotal    1771.00").items).toEqual([["Belt", 1, 1481], ["Tie", 2, 290]]);
  });
  it("knows from the heading which whole number is the quantity", () => {
    expect(read("Gupta\nDate: 05/11/2026\nItem    Qty    Rate    Amount\nBricks    500    8    4000\nTotal    4000").items).toEqual([["Bricks", 500, 4000]]);
    expect(read("Gupta\nDate: 05/11/2026\nItem    Rate    Qty    Amount\nLamp    4400    2    8800\nTotal    8800").items).toEqual([["Lamp", 2, 8800]]);
  });
  it("takes the last total where tax and discount lead from the first to it", () => {
    expect(read("Bata\nDate: 05/11/2026\nItem    Qty    Rate    Amount\nIdli (2 pcs)    1    261    261\nBelt    1    536    536\nTotal Amount    797\nCGST @9%    71.73\nSGST @9%    71.73\nTotal    940.46")).toMatchObject({ total: 940.46, items: [["Idli (2 pcs)", 1, 261], ["Belt", 1, 536]] });
  });
  it("leaves the total empty when a larger amount is printed than the rows make", () => {
    expect(read("Hotel\n09/03/2026\nTea    21.00\nPaid at counter 170.00 only").total).toBe(0);
  });
});

describe("money off", () => {
  const top = "Trend Wear\nMG Road, Pune\nBill No: TW-551\nDate: 27/12/2026\n";
  const full = (body: string) => { const x = parseBill(top + body, "pdf-text"); return { total: x.total / 100, off: x.discount / 100, items: x.items.map((i) => [i.description, i.qty, i.total / 100]), issues: x.issues }; };
  it("does not sell the discount, whatever the shop calls it", () => {
    for (const name of ["Less 10%", "10% OFF", "Flat 10% Off", "Offer", "Membership 10%", "Member Discount", "Savings", "Coupon SAVE10", "Less Discount"])
      for (const [price, off, pay] of [["899.00", "89.90", "809.10"], ["899", "89.9", "809"], ["899", "-89.9", "809.1"]])
        expect(full(`Item    Qty    Rate    Amount\nCotton Shirt    1    ${price}    ${price}\n${name}    ${off}\nNet Payable    ${pay}`)).toEqual({ total: Number(pay), off: 89.9, items: [["Cotton Shirt", 1, 899]], issues: [] });
  });
  it("reads a discount column, also where the till drops zeros or rounds", () => {
    for (const row of ["1    899.00    89.90    809.10", "1    899    89.9    809.1", "1 899 89.9 809.1"])
      for (const pay of ["809.10", "809.1", "809"])
        expect(full(`Item    Qty    MRP    Disc    Amount\nCotton Shirt    ${row}\nNet Payable    ${pay}`)).toEqual({ total: Number(pay), off: 0, items: [["Cotton Shirt", 1, 809.1]], issues: [] });
    expect(full("Item Qty Rate Disc Amount\nCotton Shirt 1 899 89.9 809\nNet Payable 809")).toEqual({ total: 809, off: 0, items: [["Cotton Shirt", 1, 809]], issues: [] });
    expect(full("Cotton Shirt\n1    899    89.9    809.1\nNet Payable    809").items).toEqual([["Cotton Shirt", 1, 809.1]]);
  });
  it("keeps whole rupees whole beside prices like 89.9", () => {
    expect(full("Item    Rate    Qty    Disc    Net\nBed Sheet    1499    2    1499    1499\nLunch Box    499    2    99.8    898.2\nKurti    899    1    89.9    809.1\nRound Off    -0.30\nTotal    3206")).toMatchObject({ total: 3206, items: [["Bed Sheet", 2, 1499], ["Lunch Box", 2, 898.2], ["Kurti", 1, 809.1]], issues: [] });
  });
  it("does not sell the taxable value", () => {
    expect(full("Item    Qty    Rate    Amount\nCotton Shirt    1    899.00    899.00\nDiscount (10%)    (89.90)\nTaxable    770.57\nCGST 2.5%    19.26\nSGST 2.5%    19.26\nNet Payable    809.10")).toEqual({ total: 809.1, off: 89.9, items: [["Cotton Shirt", 1, 899]], issues: [] });
  });
  it("follows the sums in any order of columns, with codes, discount and tax beside each other", () => {
    const head = "S.No    Item Code    Item Description    HSN Code    Qty    Unit Price    Amount    Discount    NetAmount\n";
    // The photo lost the quantity, and the money off is printed twice: per row and once more below.
    expect(full(`${head}1    AB1015MH1V    Reading Frame    90031900    899.00    899.00 10.00    89.90    809.10\n2    CD149HW07    Lens 1.49 H    90015000    325.00    325.00 10.00    32.50    292.50\nRound Off    -0.60\nTotal    1224.00    122.40    1101.00\nDiscount Applied : Rs.122.40`))
      .toEqual({ total: 1101, off: 0, items: [["Reading Frame", 1, 809.1], ["Lens 1.49 H", 1, 292.5]], issues: [] });
    expect(full("Description    MRP    Qty    Amount    Disc %    Disc    CGST    SGST    Net\nLeather Belt    450.00    2    900.00    15.00    135.00    68.85    68.85    902.70\nTotal Discount    135.00\nRounding    0.30\nInvoice Amount    903.00\nYou Saved : Rs.135.00"))
      .toMatchObject({ total: 903, items: [["Leather Belt", 2, 902.7]], issues: [] });
  });
  it("finds the total wherever it stands and whatever the spaces do", () => {
    const total = (t: string) => parseBill(t, "ocr", "", modelWith()).total / 100;
    expect(total("No.    Description    Qty    Net price    Gross worth\n1.    Garden Chair    2,00    18 000,00    39 600,00\nSUMMARY\nVAT [%]    Net worth    VAT    Gross worth\n10%    36 000,00    3 600,00    39 600,00\nTotal    $36 000,00    $3 600,00    $39 600,00")).toBe(39600);
    expect(total("Cafe Uno\n2 French Toast    36.00\n2 Coffee    20.00\n56.00\nSUBTOTAL    5.32\nTAX    61.32\nTOTAL DUE")).toBe(61.32);
    expect(total("Noodle Bar\n1 Soup    12.00\n1 Lamb    20.00\nSubtotal    $32.00\n$3.60\nTax\n$35.60\nTotal")).toBe(35.6);
    expect(total("WARUNG\nNASI GORENG  1  43.636    43.636\nTOTAL    43.636\nTAX  10.00  %    4.364\nGRAND  TOTAL    48.000\nTUNAI    100.000\nKEMBALI    52.000")).toBe(48000);
  });
  it("does not take a price for a quantity of one", () => {
    expect(full("Item    Rate    Qty    Amount\nLunch Plate    3,900    1    3,900\nDumplings    6,200    3    18,600\nTotal    22,500").items).toEqual([["Lunch Plate", 1, 3900], ["Dumplings", 3, 18600]]);
  });
  it("reads the row of a big shop with codes around the price, and leaves cash, change, points and tax alone", () => {
    const row = "ZPLU - Nova Buds Wireless 3 White\n275189    9D/9H    1/EA    1699.00    1699.00    STOR    NA    NA    NA\nHSN CODE: 85183019\n";
    const heads = "Item Description\nItem Code    Tax    Qty    Price    Total Amt Del_Type    DemoY/N    InstY/N    Delivery Date\nHSN CODE\n";
    const paid = "Loyalty Points Redeemed: 14    INR 14.00\nCash    INR 1700.00\nChange: Cash    -INR 15.00\n", tax = "TaxType    Tax Code    9.0000    1699.00    129.59\nCGST    9D    9.0000    1699.00    129.59\nSGST    9H\nPRICES INCLUSIVE OF ALL TAXES";
    const bill = (h: string, total: string) => parseBill(`Big Retail Limited Trading as\nSTARMART\nTax Invoice\nInvoice No: SLA2063567\nDate & Time:21/12/2023 21:22\n${h}${row}${total}${paid}Tax Summary\n${tax}\nor within the warranty period ter`, "ocr", "", modelWith());
    for (const x of [bill(heads, "TOTAL:    INR 1699.00\nPayment Details\n"), bill(heads, "INR 1699.00\nTOTAL:\nPayment Details\n"), bill("", "TOTAL:    INR 1699.00\n")]) {
      expect(x.items.map((i) => [i.description, i.qty, i.total])).toEqual([["ZPLU - Nova Buds Wireless 3 White", 1, 169900]]);
      expect(x).toMatchObject({ total: 169900, merchant: "STARMART", date: "2023-12-21", period: "" });
    }
    expect(bill(heads, "").items).toHaveLength(1);
    expect(bill(heads, "")).toMatchObject({ total: 169900, certainty: { total: "guess" } }); // not the 1,700 that was handed over
  });
  it("reads the rows of a medical store, where batch, expiry and pack stand between name and price", () => {
    const heads = "Asha Medico\nTAX INVOICE\nQty.  Disc Product    Disc.  HSN  Mfg. Pack  Exp.  BatchNo.    MRP  Rate  Amount  Taxable  GST% GST Amt.  Net Amt.\n";
    const rows = "3    NOVAPAR P TAB    5.00  3004  UNIX 1*10  07/27  210810754    22.70  16.2100    48.63  46.20  12  2.77  51.74\n10+1    CEFODEX 0.3 TAB    5.00  3004  UNIX 1*10  05/28  210610576    17.30  12.3600  123.60  117.42  12  7.05  131.52\n";
    const x = parseBill(`${heads}${rows}13    Total Item:2    Total Qty.:13    172    163\nTax Type    Amount  CGST  SGST  Net Amt.  Others  183.00`, "ocr", "", modelWith());
    expect(x.items.map((i) => [i.description, i.qty, i.total])).toEqual([["NOVAPAR P TAB", 3, 5174], ["CEFODEX 0.3 TAB", 10, 13152]]);
    expect(x.total).toBe(18300);
    const again = parseBill(`${heads}${rows.replace("CEFODEX 0.3 TAB", "ROZUTOR ASP 10 CAP")}Tax Type    Amount  CGST  SGST  Net Amt.    Amount  Discount  CGST+SGST/IGST  Others  183.00`, "ocr", "", modelWith());
    expect([again.total, again.discount, again.items.map((i) => i.categoryId)]).toEqual([18300, 0, ["health-personal-care/pharmacy", "health-personal-care/pharmacy"]]);
  });
  it("reads the price of a ticket and what was paid for a flight", () => {
    const total = (t: string) => parseBill(t, "ocr", "", modelWith()).total / 100;
    expect(total("redBus Ticket\nTicket Number: TU64800339 PNR No: LNBP56B\nTravels\nStar Travels\nTicket Price\nRs. 1570.0\n(inclusive of GST)\nBoarding Point\nCoimbatore")).toBe(1570);
    expect(total("SkyTrip\nCheck-in: 15 kgs (1 piece only) per adult\nYou have paid INR 5000  You saved INR 349\nDIGI YATRA")).toBe(5000);
    expect(total("Agency\nG.Amt 707.10 Ds.Amt 14.14 CGST Amt 41.58 SGST Amt 41.58 IGST Amt 0.00 Net Amt. 776.00")).toBe(776);
  });
  it("does not buy the landmark or the platform on a bus ticket", () => {
    const x = parseBill("redBus Ticket\nTicket Number: TU64800339\nTravels\nStar Travels\nTicket Price\nRs. 945.0\n(inclusive of GST)\nBoarding Point\nDelhi\nLandmark: Isbt Gate Platform No 5 And 6\nPlatform no 5 and 6, Near metro station gate no 7", "ocr", "", modelWith());
    expect([x.total, x.items]).toEqual([94500, []]);
  });
  it("does not sell the passengers of a ticket, only its charges", () => {
    const x = parseBill("IRCTC Electronic Reservation Slip\nPNR No: 6457830177    Train No: 18616\nPassenger Name    Age    Seat No\nASHWINI M    24    B2 11\nHARSHA K    23    B2 12\nTicket Fare    960.00\nConvenience Fee (Incl. of GST)    35.40\nTotal Fare    995.40", "ocr", "", modelWith());
    expect([x.total, x.items.map((i) => [i.description, i.total])]).toEqual([99540, [["Ticket Fare", 96000], ["Convenience Fee (Incl. of GST)", 3540]]]);
  });
  it("does not file a lens under watches because of its brand", () => {
    const of = (shop: string, row: string) => parseBill(`${shop}\nTAX INVOICE\nInvoice No: B77\nItem Description    HSN Code    Qty    Unit Price    Amount\n${row}\nTotal    325.00`, "ocr").items.map((i) => i.categoryId);
    expect(of("Titan Eye+", "Titan Dash Fsv 1.49 H    90015000    1    325.00    325.00")).toEqual(["health-personal-care/medical"]);
    expect(of("Titan World", "Titan Analog Watch    91021100    1    325.00    325.00")).toEqual(["shopping-fashion/watches"]);
  });
  it("still sells things whose name sounds like an offer", () => {
    expect(full("Item    Qty    Rate    Amount\nSale Banner    1    250.00    250.00\nMembership Card    1    100.00    100.00\nTotal    350.00")).toMatchObject({ total: 350, off: 0, items: [["Sale Banner", 1, 250], ["Membership Card", 1, 100]] });
  });
  it("adds the service charge and tax after a discount", () => {
    expect(full("1 Lemon Tea    290.00\n1 Rice Bowl    710.00\nDiscount 10%    -100.00\nNet Total:    900.00\nSrv Ch    45.00\nTAX    94.50\nTOTAL:    1039.50").total).toBe(1039.5);
  });
});

describe("categories by name", () => {
  it("knows book shops and home services, but not a booking", () => {
    const of = (m: string) => classifyBill(m, "").categoryId;
    expect(["BookNest", "City Books", "UrbanFix Home Services", "Sai AC Repair"].map(of)).toEqual(["education/books", "education/books", "home-living/repairs", "home-living/repairs"]);
    expect(["Ace Bookings", "Red Facebook"].map(of)).toEqual(["", ""]);
  });
  it("files cleaning work under repairs and leaves cleaning goods alone", () => {
    expect(["AC Deep Cleaning", "Gas Leak Check", "Sofa Cleaning"].map((n) => classifyItem(n).categoryId)).toEqual(Array(3).fill("home-living/repairs"));
    expect(classifyItem("Toilet Cleaning Liquid").categoryId).not.toBe("home-living/repairs");
  });

  it("reads the shopkeeper's 1515/- also when the slash was taken for a 1", () => {
    const x = parseBill("Sharma Kirana Store\nMain Bazaar, Kota\nNo.827    Date 12/3/2026\nParticulars    Qty  Rate    Amount\nAtta 5 kg    3  245  7351-\nSwitch Board    3 260  7801-\nTOTAL    15151-", "ocr", "", modelWith());
    expect([x.total, x.items.map((i) => [i.qty, i.total])]).toEqual([151500, [[3, 73500], [3, 78000]]]);
    expect(parseBill("Gupta Store\nNotebook    3  60  185/-\nShirt    2  350  700/-\nTotal Rs.    88S/-", "ocr", "", modelWith()).total).toBe(88500);
  });

  it("keeps a handwritten row whose rate cannot be read, when the amounts make the total", () => {
    const bill = (last: string) => parseBill(`Verma General Store\nNo.224    Date 14/11/2026\nParticulars    Qty  Rate    Amount\nSamosa    3 15  45/-\nSwitch Board    260  260/-\nLED Bulb    4  710  440/-\nPaint Brush    4 SS  220/-\nTOTAL    ${last}/-`, "ocr", "", modelWith());
    expect(bill("965").items.map((i) => [i.description, i.qty, i.unitPrice / 100, i.total / 100])).toEqual([["Samosa", 3, 15, 45], ["Switch Board", 1, 260, 260], ["LED Bulb", 4, 110, 440], ["Paint Brush", 4, 55, 220]]);
    expect(bill("975").issues.length).toBeGreaterThan(0);
  });

  it("reads a purchase bill between two shops, with GST in its own column", () => {
    const x = parseBill("PURCHASE BILL\nTo: Krishna General Store\nFrom: Asha Limited\nInvoice No: BILL/2024-25/48285    Date: 2024-06-29\nS.N Item    Qty  Rate    GST  Total\nSOAP 75    28  188    18%  6228\nTea Gold 500g    41  237.65    55  10230.83\nOrange Juice    37  211.68    12÷  8772.02\nTOTAL    Rs.25230.85", "ocr", "", modelWith());
    expect([x.merchant, x.total, x.items.map((i) => i.qty), x.issues]).toEqual(["Asha Limited", 2523085, [28, 41, 37], []]);
  });

  it("knows a handwritten 4 that was read as A or H, when the row proves it", () => {
    const x = parseBill("City Hall Store\nNo.102    Date 20/3/2026\nParticulars    Qty    Rate    Amount\nPaneer    2  360  720.00\nBesan    3  9s  285.00\nBiscuit    H  25  100.00\nGhee 1 ltr    A  620  2H80.00\nTotat    3585.00", "ocr", "", modelWith());
    expect([x.total, x.items.map((i) => [i.description, i.qty, i.total / 100]), x.issues]).toEqual([358500, [["Paneer", 2, 720], ["Besan", 3, 285], ["Biscuit", 4, 100], ["Ghee 1 ltr", 4, 2480]], []]);
  });

  it("lets quantity, rate and total settle what the pen left unclear", () => {
    const read = (rows: string, total: string) => parseBill(`Sharma Traders\nDate 417126\nParticulars    Qty    Rate    Amount\n${rows}\nTotal    ${total}`, "ocr", "", modelWith());
    const x = read("Soap    4 25  106\nRice    3 1605  495\nGhee    40    120\nTea    85    85", "800");
    expect([x.date, x.items.map((i) => [i.description, i.qty, i.total / 100])]).toEqual(["2026-07-04", [["Soap", 4, 100], ["Rice", 3, 495], ["Ghee", 3, 120], ["Tea", 1, 85]]]);
    // One digit of the total was lost, and every row multiplies out: the sum goes in, with a word about it.
    const y = read("Soap    1  360  360\nWater    2  25    50", "4\\0");
    expect([y.total, y.issues.length > 0]).toEqual([41000, false]);
    const z = read("Soap    1  360  360\nWater    2  25    50", "40");
    expect([z.total, z.issues.length > 0]).toEqual([41000, true]);
    expect(read("Soap    1  360  360\nWater    2  25    50", "440").total).toBe(44000); // may be a charge we did not see, so it stays
  });

  it("reads a handwritten Hindi bill even where a name is a scrawl", () => {
    const x = parseBill("मोहन किराना स्टोर\nस्टेशन रोड, जयपुर\nदिनांक 1215/26\nविवरण    मात्रा    दर    राशि\nचावल    4  360  1440/-\nसोना    40    40/-\n4 25    100/-\n31dd  2 180    36/-\nकुल    1940/-", "ocr", "hi", modelWith());
    expect([x.date, x.total, x.items.map((i) => [i.qty, i.total / 100]), x.items[2].description]).toEqual(["2026-05-12", 194000, [[4, 1440], [1, 40], [4, 100], [2, 360]], "Item 3 (name not clear)"]);
  });
});
