import assert from "node:assert/strict";
import { it } from "node:test";
import { missedSince } from "./realtime";

const event = (at: string) => ({ type: "tx:delivered", at });
const events = [event("2026-12-24T09:00:30.000Z"), event("2026-12-24T09:00:10.000Z"), event("2026-12-24T08:20:00.000Z")];

it("a new listener gets everything", () => {
  assert.deepEqual(missedSince(events, null), events);
  assert.deepEqual(missedSince(events, "not a time"), events);
});

it("a returning listener is not told again what it already had", () => {
  assert.deepEqual(missedSince(events, "2026-12-24T09:00:55.000Z"), []);
  assert.deepEqual(missedSince(events, "2026-12-24T09:00:20.000Z"), [events[0]]);
});

it("what was published just before the line went down is not lost", () => {
  assert.deepEqual(missedSince(events, "2026-12-24T09:00:31.500Z"), [events[0]]);
});
