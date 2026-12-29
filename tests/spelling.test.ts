import { describe, expect, it } from "vitest";
import { distance, keyOf, suggestSpelling, topicOf } from "@/lib/spelling";

describe("Hindi spelling suggestions", () => {
  it("puts common words right", () => {
    expect(suggestSpelling("कांस्टूक्शन")).toEqual(["कांस्ट्रक्शन"]);
    expect(suggestSpelling("रिपियर", "vehicle")).toEqual(["रिपेयर"]);
  });
  it("uses the word beside it when a reading is poor", () => {
    expect(suggestSpelling("वेमेन्")).toEqual([]);
    expect(suggestSpelling("लेनर वेमेन्")).toEqual(["लेबर पेमेंट"]);
  });
  it("leaves right words, names of people, English and numbers alone", () => {
    for (const t of ["सरसों तेल", "बासमती चावल 5 किलो", "मिस्त्री", "रमेश", "Wireless Mouse", "Item 3 (name not clear)", ""]) expect(suggestSpelling(t), t).toEqual([]);
  });
  it("keeps the rest of the name as it was", () => {
    expect(suggestSpelling("Dal कांस्टूक्शन 5kg")).toEqual(["Dal कांस्ट्रक्शन 5kg"]);
  });
  it("tells the kind of shop from the clear words", () => {
    expect(topicOf("सीमेंट 5 रेत 2 चावल")).toBe("building");
    expect(topicOf("Total 500")).toBe("");
  });
  it("counts two ways of writing one word as the same", () => {
    expect(keyOf("पेमेन्ट")).toBe(keyOf("पेमेंट"));
    expect(distance(keyOf("लेनर"), keyOf("लेबर"))).toBeLessThan(distance(keyOf("लेनर"), keyOf("चादर")));
  });
});
