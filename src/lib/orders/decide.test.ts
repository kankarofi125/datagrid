import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OrderAnswer } from "@/lib/vtu/order-answer";
import { decide, LIMIT, SETTLES_ITSELF_FROM, type CheckState } from "./decide";

const MIN = 60_000;
const HOUR = 60 * MIN;
const placed = new Date(SETTLES_ITSELF_FROM.getTime() + 8 * HOUR);
const after = (ms: number) => new Date(placed.getTime() + ms);
const say = (verdict: OrderAnswer["verdict"], more: Partial<OrderAnswer> = {}): OrderAnswer => ({ verdict, ...more });
const at = (ms: number, answer: OrderAnswer, check?: CheckState, needsCode = false) =>
  decide({ createdAt: placed, needsCode }, check, answer, after(ms));
const waits = (decision: ReturnType<typeof decide>) => {
  assert.equal(decision.do, "wait");
  return (decision as { check: CheckState }).check;
};

describe("a plain answer ends the wait at once", () => {
  it("delivers", () => assert.deepEqual(at(3_000, say("delivered")), { do: "deliver" }));
  it("refunds a failed order", () => assert.deepEqual(at(3_000, say("failed")), { do: "refund", why: "failed" }));
  it("still delivers a day later", () => assert.deepEqual(at(25 * HOUR, say("delivered")), { do: "deliver" }));
});

describe("delivered, but the token or pin has not arrived", () => {
  it("asks again for half an hour", () => {
    waits(at(2 * MIN, say("delivered"), undefined, true));
    waits(at(29 * MIN, say("delivered"), undefined, true));
  });
  it("then delivers without it", () => assert.deepEqual(at(30 * MIN, say("delivered"), undefined, true), { do: "deliver" }));
  it("stays delivered while the provider is silent or cannot find it", () => {
    let check = waits(at(1 * MIN, say("delivered"), undefined, true));
    for (const min of [5, 9, 13, 17]) check = waits(at(min * MIN, say("not_found"), check, true));
    check = waits(at(29 * MIN, say("no_answer"), check, true));
    assert.deepEqual(at(30 * MIN, say("no_answer"), check, true), { do: "deliver" });
  });
  it("unless the provider takes it back", () => {
    let check = waits(at(1 * MIN, say("delivered"), undefined, true));
    assert.deepEqual(at(2 * MIN, say("failed"), check, true), { do: "refund", why: "failed" });
    check = waits(at(2 * MIN, say("working"), check, true));
    waits(at(31 * MIN, say("no_answer"), check, true));
  });
  it("delivers at once when it is there", () => assert.deepEqual(at(3_000, say("delivered", { token: "1234" }), undefined, true), { do: "deliver" }));
});

describe("the provider never received it", () => {
  it("is believed the third time, minutes apart, once ten minutes have passed", () => {
    let check = waits(at(1 * MIN, say("not_found")));
    check = waits(at(4 * MIN, say("not_found"), check));
    check = waits(at(7 * MIN, say("not_found"), check));
    assert.deepEqual(at(10 * MIN, say("not_found"), check), { do: "refund", why: "not_found" });
  });
  it("counts once when asked several times in a minute", () => {
    let check = waits(at(11 * MIN, say("not_found")));
    for (const s of [10, 20, 60, 120]) check = waits(at(11 * MIN + s * 1000, say("not_found"), check));
    assert.equal(check.missing, 1);
  });
  it("starts over when the provider turns out to be working on it", () => {
    let check = waits(at(11 * MIN, say("not_found")));
    check = waits(at(15 * MIN, say("not_found"), check));
    check = waits(at(19 * MIN, say("working"), check));
    check = waits(at(23 * MIN, say("not_found"), check));
    assert.equal(check.missing, 1);
  });
  it("is neither helped nor undone by silence", () => {
    let check = waits(at(11 * MIN, say("not_found")));
    check = waits(at(15 * MIN, say("not_found"), check));
    check = waits(at(19 * MIN, say("no_answer"), check));
    assert.equal(check.missing, 2);
    assert.deepEqual(at(23 * MIN, say("not_found"), check), { do: "refund", why: "not_found" });
  });
});

describe("no clear answer", () => {
  for (const verdict of ["no_answer", "working"] as const) {
    it(`${verdict}: waits up to 24 hours, then returns the money`, () => {
      waits(at(24 * HOUR - 1, say(verdict)));
      assert.deepEqual(at(24 * HOUR, say(verdict)), { do: "refund", why: "limit" });
    });
  }
  it("asks often at first, then less and less", () => {
    const gap = (ms: number) => new Date(waits(at(ms, say("working"))).nextAt!).getTime() - after(ms).getTime();
    assert.deepEqual(
      [3_000, 25_000, 5 * MIN, 30 * MIN, 3 * HOUR, 12 * HOUR].map(gap),
      [5_000, 10_000, MIN, 5 * MIN, 15 * MIN, 30 * MIN]
    );
  });
  it("asks a last time right at 24 hours", () => {
    assert.equal(waits(at(24 * HOUR - 5 * MIN, say("working"))).nextAt, after(24 * HOUR).toISOString());
  });
  it("remembers what was said, for admins", () => {
    const check = waits(at(MIN, say("no_answer", { said: "HTTP 401 · Invalid token." })));
    assert.deepEqual([check.asked, check.last, check.said], [1, "no_answer", "HTTP 401 · Invalid token."]);
    assert.equal(waits(at(2 * MIN, say("working"), check)).asked, 2);
  });
});

describe("orders from before this version", () => {
  const DAY = 24 * HOUR;
  const old = new Date(SETTLES_ITSELF_FROM.getTime() - 1);
  const then = (ms: number, answer: OrderAnswer, check?: CheckState, needsCode = false) =>
    decide({ createdAt: old, needsCode }, check, answer, new Date(old.getTime() + ms));
  const nextIn = (ms: number, check: CheckState) => new Date(check.nextAt!).getTime() - (old.getTime() + ms);

  it("are delivered or refunded on a plain answer, however old", () => {
    for (const ms of [HOUR, 40 * DAY]) {
      assert.deepEqual(then(ms, say("delivered")), { do: "deliver" });
      assert.deepEqual(then(ms, say("delivered"), undefined, true), { do: "deliver" });
      assert.deepEqual(then(ms, say("failed")), { do: "refund", why: "failed" });
    }
  });
  for (const verdict of ["not_found", "no_answer", "working"] as const) {
    it(`${verdict}: are never refunded for it, and are asked about once a day`, () => {
      let check: CheckState | undefined;
      for (let ms = 11 * MIN; ms < 40 * DAY; ms += DAY) {
        check = waits(then(ms, say(verdict), check));
        assert.equal(nextIn(ms, check), DAY);
      }
    });
  }
  it("still get half an hour for a token that is on its way", () => {
    const check = waits(then(10 * MIN, say("delivered"), undefined, true));
    assert.ok(nextIn(10 * MIN, check) <= 5 * MIN);
    assert.deepEqual(then(31 * MIN, say("no_answer"), check, true), { do: "deliver" });
  });
  it("an order made at that very moment follows the new rule", () => {
    const now = new Date(SETTLES_ITSELF_FROM.getTime() + LIMIT);
    assert.deepEqual(decide({ createdAt: new Date(SETTLES_ITSELF_FROM), needsCode: false }, undefined, say("working"), now), { do: "refund", why: "limit" });
  });
});
