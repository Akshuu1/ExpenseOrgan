import { describe, expect, it } from "vitest";
import { classifyBill, classifyItem } from "@/lib/categories";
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
});
