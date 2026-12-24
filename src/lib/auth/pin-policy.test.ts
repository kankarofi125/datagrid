import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createPinGuard, memoryStore, type PinScope } from "./pin-policy";

const MIN = 60;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const RIGHT = "2580";

let clock = 0;
let guard: ReturnType<typeof createPinGuard>;
let checked = 0;

/** The real comparison takes a while, so several can be under way at once. */
const compare = async (pin: string) => {
  checked += 1;
  await new Promise((resolve) => setTimeout(resolve, 1));
  return pin === RIGHT;
};
const type = (pin: string, scope: PinScope = "pay", user = "ada") => guard.check(scope, user, pin, () => compare(pin));
const later = (seconds: number) => {
  clock += seconds * 1000;
};
const lockNow = async (scope: PinScope = "pay") => {
  await type("0001", scope);
  await type("0002", scope);
  return type("0003", scope);
};

beforeEach(() => {
  clock = Date.UTC(2026, 11, 23);
  checked = 0;
  guard = createPinGuard(memoryStore(() => clock));
});

describe("wrong PINs", () => {
  it("say how many tries are left, and the third one locks for 15 minutes", async () => {
    assert.deepEqual(await type("0001"), {
      ok: false, code: "PIN_INVALID", status: 401, attemptsLeft: 2, error: "Incorrect PIN. 2 tries left.",
    });
    assert.deepEqual(await type("0002"), {
      ok: false, code: "PIN_INVALID", status: 401, attemptsLeft: 1, error: "Incorrect PIN. 1 try left before your account locks.",
    });
    assert.deepEqual(await type("0003"), {
      ok: false, code: "PIN_LOCKED", status: 429, attemptsLeft: 0, retryAfterSec: 15 * MIN,
      error: "Too many wrong PINs. Your account is locked for 15 minutes.",
    });
  });

  it("add up over the day, not only within minutes", async () => {
    await type("0001");
    await type("0002");
    later(5 * HOUR);
    assert.equal((await type("0003")).ok, false);
    assert.equal(await guard.lockedFor("pay", "ada"), 15 * MIN);
  });

  it("are forgotten after a day without another", async () => {
    await type("0001");
    await type("0002");
    later(DAY + 1);
    assert.equal(((await type("0003")) as { attemptsLeft: number }).attemptsLeft, 2);
  });

  it("are forgotten once the right PIN is entered", async () => {
    await type("0001");
    await type("0002");
    assert.deepEqual(await type(RIGHT), { ok: true });
    assert.equal(((await type("0003")) as { attemptsLeft: number }).attemptsLeft, 2);
  });

  it("count for one person only", async () => {
    await lockNow();
    assert.deepEqual(await type(RIGHT, "pay", "bola"), { ok: true });
  });

  it("do not include an empty or half-typed PIN", async () => {
    for (const pin of ["", "12", "12345", "abcd"]) {
      assert.deepEqual(await type(pin), { ok: false, code: "PIN_REQUIRED", status: 400, error: "Enter your 4-digit PIN." });
    }
    assert.equal(checked, 0);
    assert.equal(((await type("0001")) as { attemptsLeft: number }).attemptsLeft, 2);
  });
});

describe("a lock", () => {
  it("refuses the right PIN too, without looking at it, and says how long is left", async () => {
    await lockNow();
    checked = 0;
    later(5 * MIN);
    assert.deepEqual(await type(RIGHT), {
      ok: false, code: "PIN_LOCKED", status: 429, attemptsLeft: 0, retryAfterSec: 10 * MIN,
      error: "Too many wrong PINs. Your account is locked for 10 minutes.",
    });
    assert.equal(checked, 0);
  });

  it("is not made longer by trying again meanwhile", async () => {
    await lockNow();
    later(14 * MIN);
    await type("0004");
    later(MIN);
    assert.deepEqual(await type(RIGHT), { ok: true });
  });

  it("gets longer each time: 15 minutes, an hour, then a day", async () => {
    for (const expected of [15 * MIN, HOUR, DAY, DAY]) {
      await lockNow();
      assert.equal(await guard.lockedFor("pay", "ada"), expected);
      later(expected);
      assert.equal(await guard.lockedFor("pay", "ada"), 0);
    }
  });

  it("starts at 15 minutes again once the right PIN was entered", async () => {
    await lockNow();
    later(15 * MIN);
    await type(RIGHT);
    await lockNow();
    assert.equal(await guard.lockedFor("pay", "ada"), 15 * MIN);
  });
});

describe("paying and signing in", () => {
  it("wrong PINs while paying lock both", async () => {
    await lockNow("pay");
    assert.equal(await guard.lockedFor("login", "ada"), 15 * MIN);
    assert.equal((await type(RIGHT, "login")).ok, false);
  });

  it("wrong PINs at sign-in do not stop payments: anyone who knows the number can type them", async () => {
    await lockNow("login");
    assert.equal(await guard.lockedFor("login", "ada"), 15 * MIN);
    assert.deepEqual(await type(RIGHT, "pay"), { ok: true });
    assert.equal(await guard.lockedFor("login", "ada"), 15 * MIN);
  });

  it("a payment lock never shortens a longer sign-in lock", async () => {
    await lockNow("login");
    later(15 * MIN);
    await lockNow("login");
    await lockNow("pay");
    assert.equal(await guard.lockedFor("login", "ada"), HOUR);
  });
});

describe("many at the same moment", () => {
  it("guesses: the right one among them is refused, and it is one lock, not several", async () => {
    const replies = await Promise.all([...Array.from({ length: 9 }, (_, i) => type(`000${i}`)), type(RIGHT)]);
    assert.deepEqual(replies.filter((reply) => reply.ok), []);
    assert.equal(replies.filter((reply) => !reply.ok && reply.code === "PIN_INVALID").length, 2);
    later(15 * MIN);
    await lockNow();
    assert.equal(await guard.lockedFor("pay", "ada"), HOUR);
  });

  it("the right PIN ten times: all go through", async () => {
    const replies = await Promise.all(Array.from({ length: 10 }, () => type(RIGHT)));
    assert.deepEqual(replies, Array.from({ length: 10 }, () => ({ ok: true })));
  });
});

describe("a new PIN", () => {
  it("opens everything and forgets earlier locks", async () => {
    await lockNow("pay");
    later(15 * MIN);
    await lockNow("pay");
    await guard.clear("ada");
    assert.equal(await guard.lockedFor("pay", "ada"), 0);
    assert.equal(await guard.lockedFor("login", "ada"), 0);
    await lockNow("pay");
    assert.equal(await guard.lockedFor("pay", "ada"), 15 * MIN);
  });

  it("proving the phone number alone opens sign-in only", async () => {
    await lockNow("pay");
    await guard.clear("ada", ["login"]);
    assert.equal(await guard.lockedFor("login", "ada"), 0);
    assert.equal(await guard.lockedFor("pay", "ada"), 15 * MIN);
  });
});
