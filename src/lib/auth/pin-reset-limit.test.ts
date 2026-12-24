import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resetCodeWait } from "./pin-reset-limit";

const now = Date.UTC(2026, 11, 23, 12);
const MIN = 60_000;
const HOUR = 60 * MIN;
/** When codes were sent, newest first. */
const ago = (...ms: number[]) => ms.map((t) => now - t);

describe("how many PIN reset codes one account can get", () => {
  it("the first ones at once", () => {
    assert.equal(resetCodeWait([], now), 0);
    assert.equal(resetCodeWait(ago(MIN, 5 * MIN, 10 * MIN, 20 * MIN), now), 0);
  });
  it("five in an hour, then a wait until the first of them is an hour old", () => {
    assert.equal(resetCodeWait(ago(MIN, 5 * MIN, 10 * MIN, 20 * MIN, 50 * MIN), now), 10 * 60);
    assert.equal(resetCodeWait(ago(MIN, 5 * MIN, 10 * MIN, 20 * MIN, 61 * MIN), now), 0);
  });
  it("ten in a day", () => {
    const spread = Array.from({ length: 10 }, (_, i) => (i + 1) * 2 * HOUR);
    assert.equal(resetCodeWait(ago(...spread), now), 4 * 60 * 60);
    assert.equal(resetCodeWait(ago(...spread.slice(0, 9)), now), 0);
  });
});
