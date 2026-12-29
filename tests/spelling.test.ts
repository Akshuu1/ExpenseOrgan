import { describe, expect, it } from "vitest";
import { chanceOf, distance, keyOf, mendReading, suggestSpelling, topicOf, tidyVowels } from "@/lib/spelling";
import type { Slice } from "@/lib/slices";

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

describe("comparing a word with the picture", () => {
  // Each letter in one slice, with a slice of nothing between. A letter may come with a second one it could also be.
  const picture = (letters: string[]): Slice[] => [{ "": 1 }, ...letters.flatMap((l) => {
    const [a, b] = l.split("|");
    return [b === undefined ? { [a]: 1 } : { [a]: 0.55, [b]: 0.44 }, { "": 1 }] as Slice[];
  })];
  const reading = (letters: string[]) => ({ text: letters.map((l) => l.split("|")[0]).join(""), sure: 0.7, slices: picture(letters) });

  it("knows how likely each word is", () => {
    const p = picture(["ल", "े", "न|ब", "र"]);
    expect(Math.exp(chanceOf(p, "लेनर"))).toBeCloseTo(0.55);
    expect(Math.exp(chanceOf(p, "लेबर"))).toBeCloseTo(0.44);
    expect(Math.exp(chanceOf(p, "चादर"))).toBeLessThan(1e-9);
  });
  it("puts a word right when the picture allows it", () => {
    expect(mendReading(reading(["ल", "े", "न|ब", "र"]))).toMatchObject({ text: "लेबर", mended: true, sure: 0.9 });
    expect(mendReading(reading(["ल", "े", "न|ब", "र", " ", "5", "0"])).text).toBe("लेबर 50");
  });
  it("leaves clear words, names, numbers and English as they are", () => {
    for (const t of ["र म े श", "च ा व ल", "ट ि म क ी", "1 5 5", "T o t a l"]) expect(mendReading(reading(t.split(" "))), t).toMatchObject({ text: t.replaceAll(" ", ""), mended: false });
  });
  it("parts two words that ran together, and drops a dot standing alone", () => {
    expect(mendReading(reading([..."न्यूफैशन"])).text).toBe("न्यू फैशन");
    expect(mendReading(reading([..."किलोग्राम"])).text).toBe("किलोग्राम");
    expect(mendReading(reading([..."वस्त्र ं भंडार"])).text).toBe("वस्त्र भंडार");
  });
  it("only offers the name of a person", () => {
    const r = mendReading(reading(["प|स", "ु", "ध", "ा", "क", "र"]));
    expect(r).toMatchObject({ text: "पुधाकर", mended: false, maybe: { पुधाकर: ["सुधाकर"] } });
    expect(suggestSpelling("पुधाकर कांस्ट्रक्शन", "building", r.maybe)).toEqual(["सुधाकर कांस्ट्रक्शन"]);
  });
});

it("puts a short i back behind its letter when it was read before it", () => {
  expect(tidyVowels("कृिष")).toBe("कृषि");
  expect(tidyVowels("मिठाई")).toBe("मिठाई");
});
