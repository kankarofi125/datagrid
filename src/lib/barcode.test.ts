import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { barcode, barcodePath } from "./barcode";

/** The widths of the bars and the spaces between them, in order. */
const widths = (text: string) => {
  const code = barcode(text)!;
  const all: number[] = [];
  code.bars.forEach((bar, i) => {
    const next = code.bars[i + 1];
    all.push(bar.width);
    if (next) all.push(next.x - bar.x - bar.width);
  });
  return all.join("");
};

describe("the barcode of an order reference", () => {
  it("is the published Code 128 for a known text", () => {
    // Start B, "P", "J", "J", "1", "2", "3", "C", check character 55, stop.
    assert.equal(
      widths("PJJ123C"),
      "211214" + "313121" + "112133" + "112133" + "123221" + "223211" + "221132" + "131321" + "311321" + "2331112"
    );
  });
  it("packs the date of a reference two digits at a time", () => {
    // 20 symbols of 11 modules and the stop of 13; one letter or digit per symbol would take 255.
    assert.equal(barcode("DG-20261109-AB58F8ML")!.width, 20 * 11 + 13);
  });
  it("ends on a bar, starts at zero and never overlaps", () => {
    const code = barcode("DG-20261109-AB58F8ML")!;
    assert.equal(code.bars[0]!.x, 0);
    code.bars.slice(1).forEach((bar, i) => assert.ok(bar.x > code.bars[i]!.x + code.bars[i]!.width));
    const last = code.bars.at(-1)!;
    assert.equal(last.x + last.width, code.width);
  });
  it("differs for references that differ in one character", () => {
    assert.notEqual(widths("DG-20261109-AB58F8ML"), widths("DG-20261109-AB58F8MM"));
  });
  it("is left out when it could not be read", () => {
    for (const text of ["", "₦500", "line\nbreak", "x".repeat(33)]) assert.equal(barcode(text), null);
  });
  it("draws one closed shape per bar", () => {
    const code = barcode("A")!;
    const path = barcodePath(code, 40);
    assert.ok(path.startsWith("M0 0h2v40h-2z"));
    assert.equal(path.split("z").length - 1, code.bars.length);
  });
});
