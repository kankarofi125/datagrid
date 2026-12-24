import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createOrderKeys, type KeyStore } from "./order-keys";

const HOUR = 60 * 60_000;
const AIRTIME = "/api/vtu/airtime";
const order = { phone: "08031234567", amount: 500, networkCode: "MTN" };
const ok = { ok: true, status: 200 };
const refused = (status: number, code?: string) => ({ ok: false, status, code });

/** A browser's storage: every tab and every reload gets its own `createOrderKeys` on the same one. */
function browser() {
  const kept = new Map<string, string>();
  const store: KeyStore = {
    get length() {
      return kept.size;
    },
    key: (i) => [...kept.keys()][i] ?? null,
    getItem: (name) => kept.get(name) ?? null,
    setItem: (name, value) => void kept.set(name, value),
    removeItem: (name) => void kept.delete(name),
  };
  let now = Date.parse("2026-12-24T08:00:00Z");
  return {
    kept,
    store,
    page: () => createOrderKeys(() => store, () => now),
    wait: (ms: number) => void (now += ms),
  };
}

describe("an order that got no answer", () => {
  it("keeps its key when it is tried again, also after a reload and in another tab", () => {
    const { page } = browser();
    const here = page();
    const first = here.open(AIRTIME, order);
    assert.equal(first.unanswered, false);
    here.sending(first);
    here.heard(first, null);
    for (const keys of [here, page(), page()]) {
      const again = keys.open(AIRTIME, { ...order });
      assert.equal(again.key, first.key);
      assert.equal(again.unanswered, true);
    }
  });

  it("is remembered from the moment it is sent, so closing the page meanwhile loses nothing", () => {
    const { page } = browser();
    const first = page().open(AIRTIME, order);
    page().sending(first);
    assert.equal(page().open(AIRTIME, order).key, first.key);
  });

  it("is not mixed up with another order, and several can be waiting", () => {
    const { page } = browser();
    const keys = page();
    const orders: [string, object][] = [
      [AIRTIME, order],
      [AIRTIME, { ...order, amount: 1000 }],
      [AIRTIME, { ...order, phone: "08031234568" }],
      ["/api/wallet/transfer", order],
    ];
    const sent = orders.map(([to, what]) => {
      const attempt = keys.open(to, what);
      keys.sending(attempt);
      keys.heard(attempt, null);
      return attempt.key;
    });
    assert.equal(new Set(sent).size, orders.length);
    assert.deepEqual(orders.map(([to, what]) => page().open(to, what).key), sent);
    keys.heard(keys.open(AIRTIME, order), ok);
    assert.notEqual(page().open(AIRTIME, order).key, sent[0]);
    assert.equal(page().open(...orders[1]).key, sent[1]);
  });

  it("is the same order when only the name on the account came back different", () => {
    const { page } = browser();
    const bill = { billerCode: "IKEDC", meter: "04123456789", meterType: "prepaid", amount: 2000 };
    const first = page().open("/api/vtu/electricity", { ...bill, customerName: "ADE OBI" });
    page().sending(first);
    for (const same of [bill, { customerName: undefined, ...bill }, { customerName: "Obi, Ade", ...bill, meterType: "prepaid" }]) {
      assert.equal(page().open("/api/vtu/electricity", same).key, first.key);
    }
  });

  it("is forgotten after a day", () => {
    const { page, wait, kept } = browser();
    const first = page().open(AIRTIME, order);
    page().sending(first);
    wait(24 * HOUR - 1);
    assert.equal(page().open(AIRTIME, order).key, first.key);
    wait(1);
    assert.notEqual(page().open(AIRTIME, order).key, first.key);
    const other = page().open(AIRTIME, { ...order, amount: 100 });
    page().sending(other);
    assert.equal(kept.size, 1, "the old one is cleared out");
  });
});

describe("what the server says", () => {
  /** An order that was sent once and got no answer, tried again after a reload. */
  const again = () => {
    const { page } = browser();
    const first = page().open(AIRTIME, order);
    page().sending(first);
    const keys = page();
    const attempt = keys.open(AIRTIME, order);
    keys.sending(attempt);
    return { page, keys, attempt, key: first.key };
  };

  for (const [what, reply] of [
    ["paid", ok],
    ["not enough money", refused(402, "INSUFFICIENT")],
    ["failed at the network", refused(502, "PROVIDER_FAILED")],
    ["ended before", refused(409, "IDEMPOTENCY_FAILED")],
  ] as const) {
    it(`${what}: the order is over, the next one is new`, () => {
      const { page, keys, attempt, key } = again();
      keys.heard(attempt, reply);
      assert.equal(attempt.unanswered, false);
      assert.notEqual(attempt.key, key);
      assert.notEqual(page().open(AIRTIME, order).key, key);
    });
  }

  // These are said before the server has looked for the earlier try, which can have gone through.
  for (const [what, reply] of [
    ["a wrong PIN", refused(400, "PIN_INVALID")],
    ["a locked PIN", refused(429, "PIN_LOCKED")],
    ["signed out", refused(401)],
    ["too many requests", refused(429)],
    ["still running", refused(409, "RUNNING")],
    ["the server broke", refused(500)],
    ["the site is paused", refused(503)],
    ["no answer again", null],
  ] as const) {
    it(`${what}: says nothing about the first try, so it stays the same order`, () => {
      const { page, keys, attempt, key } = again();
      keys.heard(attempt, reply);
      assert.equal(attempt.unanswered, true);
      assert.equal(attempt.key, key);
      assert.equal(page().open(AIRTIME, order).key, key);
    });
  }

  it("a first try that is refused leaves nothing behind", () => {
    for (const reply of [refused(400, "PIN_INVALID"), refused(409, "PRICE_CHANGED"), refused(409, "OFF_SALE"), refused(401)]) {
      const { page, kept } = browser();
      const attempt = page().open(AIRTIME, order);
      page().sending(attempt);
      page().heard(attempt, reply);
      assert.equal(kept.size, 0);
      assert.equal(attempt.unanswered, false);
    }
  });

  it("a first try that is running or that broke the server is remembered", () => {
    for (const reply of [refused(409, "RUNNING"), refused(500), refused(502)]) {
      const { page } = browser();
      const attempt = page().open(AIRTIME, order);
      page().sending(attempt);
      page().heard(attempt, reply);
      assert.equal(page().open(AIRTIME, order).key, attempt.key);
    }
  });
});

describe("what is stored", () => {
  it("shows neither the number nor what was bought", () => {
    const { page, kept } = browser();
    const attempt = page().open("/api/identity/verify", { serviceCode: "NIN_VERIFY", identifier: "12345678901", phone: "08031234567" });
    page().sending(attempt);
    const text = JSON.stringify([...kept]);
    for (const secret of ["12345678901", "08031234567", "8031234567", "NIN_VERIFY", "identity"]) assert.ok(!text.includes(secret), text);
    assert.ok([...kept.keys()][0].length < 30);
  });

  it("damaged or foreign entries are ignored and left to their owners", () => {
    const { page, kept } = browser();
    const attempt = page().open(AIRTIME, order);
    page().sending(attempt);
    const [name] = kept.keys();
    kept.set("dg_low_data", "1");
    for (const bad of ["", "{", "null", "[]", '{"key":5,"at":1}', '{"key":"x"}']) {
      kept.set(name, bad);
      assert.equal(page().open(AIRTIME, order).unanswered, false, bad);
    }
    page().sending(page().open(AIRTIME, { ...order, amount: 1 }));
    assert.equal(kept.get("dg_low_data"), "1");
  });

  const blocked: [string, () => KeyStore][] = [
    ["not allowed at all", () => { throw new DOMException("The operation is insecure.", "SecurityError"); }],
    ["missing", () => undefined as unknown as KeyStore],
    ["full", () => ({ ...browser().store, length: 0, setItem: () => { throw new DOMException("Full", "QuotaExceededError"); } })],
  ];
  for (const [what, store] of blocked) {
    it(`storage ${what}: still safe until the page is left`, () => {
      const keys = createOrderKeys(store);
      const attempt = keys.open(AIRTIME, order);
      keys.sending(attempt);
      keys.heard(attempt, null);
      const other = keys.open(AIRTIME, { ...order, amount: 100 });
      keys.sending(other);
      keys.heard(other, null);
      assert.equal(keys.open(AIRTIME, order).key, attempt.key);
      keys.heard(keys.open(AIRTIME, order), ok);
      assert.notEqual(keys.open(AIRTIME, order).key, attempt.key);
      assert.equal(keys.open(AIRTIME, { ...order, amount: 100 }).key, other.key);
    });
  }
});
