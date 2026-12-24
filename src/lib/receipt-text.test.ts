import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { customerTrail, isWaiting, ORDER_ENDED, ORDER_NO_CODE, ORDER_WAITING, purchaseError, receiptCells, waitingNote, type ReceiptFacts } from "./receipt-text";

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

describe("the facts on a ticket", () => {
  const cells = (r: Partial<ReceiptFacts>) => {
    const { top, lines } = receiptCells(
      { orderRef: "DG-20261224-AAAAAAAA", service: "DATA", status: "DELIVERED", amount: 500, ...r },
      (naira) => `₦${naira}`
    );
    const labels = (rows: { label: string }[][]) => rows.map((row) => row.map((c) => c.label).join(" + "));
    return { top: labels(top), lines: labels(lines) };
  };
  it("lead with what was bought and for whom, and say nothing twice", () => {
    assert.deepEqual(cells({ planName: "1GB, 30 days", phone: "08091234567", networkCode: "MTN", payerName: "Ada" }), {
      top: ["Product + Recipient"],
      lines: ["Service + Network", "Account holder + Paid with", "Status"],
    });
  });
  it("lead with the meter, also when a phone number was given", () => {
    assert.deepEqual(cells({ service: "ELECTRICITY", meterNumber: "45081234567", phone: "08091234567", faceValue: 480 }), {
      top: ["Service + Meter number"],
      lines: ["Electricity + Service charge", "Recipient + Paid with", "Status"],
    });
  });
  it("lead with both sides of money received", () => {
    assert.deepEqual(cells({ service: "WALLET_TRANSFER", phone: "08091234567", transferIn: { sender: "Ada", recipient: "Bola" } }), {
      top: ["Sender + Recipient"],
      lines: ["Service + Paid with", "Status"],
    });
  });
  it("give a long value a line of its own and leave no gap before it", () => {
    assert.deepEqual(cells({ service: "WALLET_FUND", customerName: "Oluwaseun Temitope Adebayo-Ogunlesi", networkCode: "MTN" }), {
      top: ["Service + Paid with"],
      lines: ["Network + Status", "Customer"],
    });
  });
  it("name the network the way customers know it", () => {
    const { lines } = receiptCells({ orderRef: "DG-1", service: "AIRTIME", status: "DELIVERED", amount: 100, phone: "08091234567", networkCode: "NINEMOBILE" }, (naira) => `₦${naira}`);
    assert.equal(lines.flat().find((c) => c.label === "Network")?.value, "9mobile");
  });
  it("never leave the reference out silently: it is not a cell, the stub shows it", () => {
    assert.ok(!JSON.stringify(cells({})).includes("Reference"));
  });
});
