import assert from "node:assert/strict";
import { describe, it } from "node:test";
import vm from "node:vm";
import { ARRIVAL_SCRIPT, arrivalHash, readArrival } from "./arrival";

const NOW = 1_766_500_000_000;

describe("carrying the badge from sign-in to the app", () => {
  it("arrives where it left", () => {
    assert.deepEqual(readArrival(arrivalHash(195, 412.46, NOW), NOW + 900), { x: 195, y: 412.5, since: NOW });
    assert.deepEqual(readArrival(arrivalHash(0, 1080, NOW), NOW), { x: 0, y: 1080, since: NOW });
  });
  it("ignores other links", () => {
    for (const hash of ["", "#", "#main", "#in=", "#in=1,2", "#in=a,b,c", "#in=-5,10,1766500000000", "#in=1,2,3", "#in=10,10,1766500000000,x"]) {
      assert.equal(readArrival(hash, NOW), null, hash);
    }
  });
  it("does not replay for a saved link, a restored tab or a changed clock", () => {
    const hash = arrivalHash(195, 400, NOW);
    assert.equal(readArrival(hash, NOW + 21_000), null);
    assert.equal(readArrival(hash, NOW - 2_000), null);
  });
});

describe("the script in the app's pages", () => {
  /** A page with nothing but what the script asks for before it draws. */
  function run(hash: string, { reduced = false, lowData = false } = {}) {
    const seen: string[] = [];
    const location = { hash, pathname: "/dashboard", search: "?a=1" };
    const context = {
      location,
      history: { replaceState: (_: unknown, __: string, url: string) => seen.push(`address ${url}`) },
      matchMedia: () => ({ matches: reduced }),
      localStorage: { getItem: (key: string) => (key === "dg_low_data" && lowData ? "1" : null) },
      document: {
        documentElement: {},
        createElement: (tag: string) => {
          seen.push(tag);
          return { getContext: () => null };
        },
      },
      Date: { now: () => NOW + 500 },
    };
    // Its own world: anything it borrowed from this module would be missing here.
    vm.runInNewContext(ARRIVAL_SCRIPT, context);
    return seen;
  }

  it("does nothing on an ordinary visit", () => {
    assert.deepEqual(run(""), []);
    assert.deepEqual(run("#main"), []);
  });
  it("clears the address, then draws", () => {
    assert.deepEqual(run(arrivalHash(195, 400, NOW)), ["address /dashboard?a=1", "canvas"]);
  });
  it("only clears the address when it is too late, or motion is not wanted", () => {
    const cleared = ["address /dashboard?a=1"];
    assert.deepEqual(run(arrivalHash(195, 400, NOW - 60_000)), cleared);
    assert.deepEqual(run(arrivalHash(195, 400, NOW), { reduced: true }), cleared);
    assert.deepEqual(run(arrivalHash(195, 400, NOW), { lowData: true }), cleared);
  });
  it("cannot end its own script tag", () => {
    assert.doesNotMatch(ARRIVAL_SCRIPT, /<\/|<!--/);
  });
});
