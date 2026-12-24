import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clockText, pinLockedText, pinWrongText, readPinProblem, waitText } from "./pin-feedback";

describe("how long a wait is, in words", () => {
  for (const [sec, text] of [
    [1, "1 minute"],
    [60, "1 minute"],
    [61, "2 minutes"],
    [15 * 60, "15 minutes"],
    [59 * 60 + 1, "1 hour"],
    [60 * 60, "1 hour"],
    [60 * 60 + 1, "2 hours"],
    [24 * 60 * 60, "24 hours"],
  ] as const) {
    it(`${sec} seconds: ${text}`, () => assert.equal(waitText(sec), text));
  }
});

describe("the clock on a locked account", () => {
  for (const [sec, text] of [[900, "15:00"], [899, "14:59"], [61, "1:01"], [9, "0:09"], [0, "0:00"], [3600, "1:00:00"], [86399, "23:59:59"]] as const) {
    it(`${sec} seconds: ${text}`, () => assert.equal(clockText(sec), text));
  }
});

describe("what a customer reads after a wrong PIN", () => {
  it("how many tries are left", () => {
    assert.equal(pinWrongText(2), "Incorrect PIN. 2 tries left.");
    assert.equal(pinWrongText(1), "Incorrect PIN. 1 try left before your account locks.");
  });
  it("how long the lock lasts", () => {
    assert.equal(pinLockedText(900), "Too many wrong PINs. Your account is locked for 15 minutes.");
  });
});

describe("the PIN part of a refusal", () => {
  const now = 1_000_000;
  it("a wrong PIN, with the tries left", () => {
    assert.deepEqual(readPinProblem({ code: "PIN_INVALID", error: "Incorrect PIN. 1 try left.", attemptsLeft: 1 }, now), {
      message: "Incorrect PIN. 1 try left.",
      attemptsLeft: 1,
      lockedUntil: null,
    });
  });
  it("a lock, with the moment it ends", () => {
    assert.deepEqual(readPinProblem({ code: "PIN_LOCKED", error: "Locked.", retryAfterSec: 90 }, now), {
      message: "Locked.",
      attemptsLeft: 0,
      lockedUntil: now + 90_000,
    });
  });
  it("nothing, when it was refused for another reason", () => {
    assert.equal(readPinProblem({ code: "INSUFFICIENT", error: "Insufficient balance" }, now), null);
    // Too many identity checks is also a 429, but it is not a lock.
    assert.equal(readPinProblem({ error: "Too many verification requests. Please retry in 30s." }, now), null);
    assert.equal(readPinProblem({ code: "PIN_REQUIRED", error: "Set a 4-digit transaction PIN first" }, now), null);
  });
});
