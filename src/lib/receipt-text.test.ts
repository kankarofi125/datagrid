import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { customerTrail, isWaiting, ORDER_ENDED, ORDER_NO_CODE, ORDER_WAITING, purchaseError, waitingNote } from "./receipt-text";

const step = (status: string, note?: string) => ({ at: "2026-12-23T08:00:00Z", status, note });
const sent = [step("PENDING", "Order created"), step("PROCESSING", "Wallet debited · balance ₦4500")];
const notes = (steps: ReturnType<typeof step>[]) => customerTrail(steps).map((s) => s.note);

describe("what a customer reads in an order's history", () => {
  for (const reason of Object.values(ORDER_ENDED)) {
    it(`our own reason: ${reason}`, () => {
      const steps = [...sent, step("PROCESSING", ORDER_WAITING), step("FAILED", reason), step("REFUNDED", "Auto-refund · balance ₦5000")];
      assert.deepEqual(notes(steps).slice(2), [ORDER_WAITING, reason, "Auto-refund · balance ₦5,000.00"]);
      assert.equal(purchaseError("anything", steps), reason);
    });
  }
  it("what to do when the code never came", () => {
    assert.equal(notes([...sent, step("DELIVERED", ORDER_NO_CODE)])[2], ORDER_NO_CODE);
  });
  it("never a supplier's words", () => {
    assert.equal(notes([...sent, step("FAILED", "Insufficient balance, fund your wallet")])[2], "This order could not be completed.");
    assert.equal(notes([...sent, step("DELIVERED", "Confirmed by alrahuz")])[2], undefined);
  });
});

describe("an order that is still waiting", () => {
  it("is one that has not ended", () => {
    assert.deepEqual(["PENDING", "PROCESSING", "DELIVERED", "FAILED", "REFUNDED", undefined, null].filter(isWaiting), ["PENDING", "PROCESSING"]);
  });
  it("comes with an explanation, until it ends", () => {
    assert.match(waitingNote("DATA", "PROCESSING") ?? "", /your money comes back/);
    assert.equal(waitingNote("DATA", "DELIVERED"), null);
    assert.equal(waitingNote("DATA", "REFUNDED"), null);
  });
  it("not a top-up, which took nothing from the wallet", () => {
    assert.equal(waitingNote("WALLET_FUND", "PENDING"), null);
  });
});
