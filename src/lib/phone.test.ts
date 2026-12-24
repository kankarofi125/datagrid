import assert from "node:assert/strict";
import { it } from "node:test";
import { networkName } from "./phone";

it("a network is printed the way customers know it, never as our code for it", () => {
  assert.deepEqual(["NINEMOBILE", "AIRTEL", "GLO", "MTN", "DSTV", "", null, undefined].map((c) => networkName(c)), ["9mobile", "Airtel", "Glo", "MTN", "DSTV", null, null, null]);
});
