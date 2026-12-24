import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { companyNumber, whatsAppNumber } from "./support";

describe("the support number", () => {
  it("is turned into what a WhatsApp link needs", () => {
    for (const typed of ["2348031234567", "+234 803 123 4567", "08031234567", "0803-123-4567", "8031234567", "23408031234567"]) {
      assert.equal(whatsAppNumber(typed), "2348031234567", typed);
    }
    assert.equal(whatsAppNumber("+44 7911 123456"), "447911123456");
  });

  it("is not set when it cannot be anyone's number", () => {
    for (const typed of ["", "  ", null, undefined, 5, {}, "soon", "2348000000000", "08000000000", "0803123", "23480312345", "234803123456789", "12345", "00000000000", "1234567890123456"]) {
      assert.equal(whatsAppNumber(typed), null, String(typed));
    }
  });
});

describe("the company number", () => {
  it("reads the same however it was typed", () => {
    for (const typed of ["1234567", "RC 1234567", "RC1234567", "rc: 1234567", " RC-1234567 "]) {
      assert.equal(companyNumber(typed), "RC 1234567", typed);
    }
    assert.equal(companyNumber("BN 7654321"), "BN 7654321");
  });

  it("is not shown until there is one", () => {
    for (const typed of ["", "RC ————", "RC", null, undefined, 0, {}]) assert.equal(companyNumber(typed), null, String(typed));
  });
});
