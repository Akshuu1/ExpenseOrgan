import { describe, expect, it } from "vitest";
import { doubts, pickReading, putBack } from "@/lib/names";

/** A printed row: each word is [text, how sure the reader is, where it starts, where it ends]. */
const row = (y: number, ...words: [string, number, number, number][]) => ({
  text: words.map((w) => w[0]).join(" ") + "\n",
  bbox: { x0: 0, x1: 900, y0: y, y1: y + 30 },
  words: words.map(([text, confidence, x0, x1]) => ({ text, confidence, bbox: { x0, x1, y0: y, y1: y + 30 } })),
}) as unknown as Parameters<typeof doubts>[0][number];

describe("item names in Indian scripts", () => {
  const lines = [
    row(0, ["MG", 96, 0, 40], ["Rd", 30, 50, 90], ["560001", 95, 100, 190]),
    row(40, ["Item", 60, 0, 60], ["Amount", 96, 800, 900]),
    row(80, ["FIAT", 17, 0, 70], ["ATA", 21, 80, 140], ["1", 96, 500, 510], ["45.00", 96, 800, 880]),
    row(120, ["Toothpaste", 96, 0, 150], ["1", 96, 500, 510], ["95.00", 96, 800, 880]),
    row(160, ["Dal", 96, 0, 50], ["IER", 78, 60, 110], ["aie", 30, 120, 170], ["2", 96, 500, 510], ["82.00", 40, 800, 880]),
    row(200, ["Total", 96, 600, 680], ["222.00", 96, 800, 890]),
    row(240, ["ENN", 24, 0, 90]),
  ];
  it("doubts only the garbled words of a name, never the numbers, header or address", () => {
    expect(doubts(lines).map((d) => d.words)).toEqual([["FIAT", "ATA"], ["IER", "aie"]]);
  });
  it("takes the most certain reading that is in its own script", () => {
    expect(pickReading([{ language: "hi", text: "बासमती चावल\n", confidence: 92 }, { language: "ta", text: "எபி ௭௭௭", confidence: 52 }])).toBe("बासमती चावल");
    expect(pickReading([{ language: "bn", text: "চাল", confidence: 93 }, { language: "kn", text: "2", confidence: 96 }])).toBe("চাল");
    expect(pickReading([{ language: "hi", text: "Rice", confidence: 95 }, { language: "ta", text: "எபி", confidence: 55 }])).toBe("");
  });
  it("lets the script of the rest of the bill settle a close call", () => {
    const close = [{ language: "pa", text: "। ਗਧ ਧਜ਼ੀ", confidence: 83 }, { language: "hi", text: "। चाय पत्ती", confidence: 81 }];
    expect(pickReading(close, "hi")).toBe("चाय पत्ती");
  });
  it("puts the name back and leaves the rest of the row alone", () => {
    const text = lines.map((l) => l.text).join("");
    expect(putBack(text, doubts(lines)[1], "अरहर दाल")).toContain("Dal अरहर दाल 2 82.00");
  });
});
