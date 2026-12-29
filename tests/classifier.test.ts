import { describe, expect, it } from "vitest";
import { CATEGORIES, classifyItem, UNSORTED } from "@/lib/categories";
import { EXAMPLES } from "@/lib/category-examples";
import { nearest } from "@/lib/classifier";
import { parseBill } from "@/lib/parse";

const of = (name: string, bill = "") => classifyItem(name, bill).categoryId;

describe("filing items by name", () => {
  it("only teaches categories that exist", () => {
    const ids = new Set(CATEGORIES.map((c) => c.id));
    expect(Object.keys(EXAMPLES).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("knows Hindi, Hinglish and English names it was never shown word for word", () => {
    expect(of("राजमिस्त्री मजदूरी 5 दिन")).toBe("home-living/construction-labour");
    expect(of("सीमेंट 20 बोरी")).toBe("home-living/construction-labour");
    expect(of("ऑयल पेंट 4 लीटर")).toBe("home-furniture/home-improvement");
    expect(of("सरसों तेल 1 लीटर")).toBe("grocery-household/food-groceries");
    expect(of("Bata chappal")).toBe("shopping-fashion/footwear");
    expect(of("tamatar 1 kg")).toBe("grocery-household/fruits-vegetables");
  });

  it("forgives a spelling mistake, and says which example it went by", () => {
    expect(nearest("Shampooo")).toMatchObject({ categoryId: "health-personal-care/personal-care", example: "shampoo" });
  });

  it("leaves a name it does not know alone", () => {
    for (const name of ["xkq brvt", "ABC 123", "Item 3 (name not clear)", "मिषप्लरी", ""]) expect(of(name), name).toBe(UNSORTED);
  });

  it("does not mistake a repair for the thing repaired", () => {
    expect(classifyItem("geyser repair visit")).toEqual({ categoryId: "home-living/repairs", kind: "service" });
  });

  it("files a misread Hindi bill by what the names most likely were, and keeps the names", () => {
    const x = parseBill("शर्मा कांस्ट्रक्शन\nलेनर वेमेन्  168  400  67200\nमिषप्लरी  65  600  39000\nकुल योग  106200", "ocr");
    expect(x.categoryId).toBe("home-living/construction-labour");
    expect(x.items.map((i) => [i.description, i.categoryId])).toEqual([["लेनर वेमेन्", "home-living/construction-labour"], ["मिषप्लरी", "home-living/construction-labour"]]);
  });
});
