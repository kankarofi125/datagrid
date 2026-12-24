import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findInList, idsFor, readAnswer, type Asked, type OrderAnswer } from "./order-answer";

const data: Asked = { service: "DATA", recipient: "08030000000", ref: "9001", key: "user1:buy_1" };
const topup: Asked = { ...data, service: "AIRTIME", ref: "topup:9001" };
const bill: Asked = { service: "ELECTRICITY", recipient: "45012345678", ref: "bill:9001", key: "user1:bill_1" };
const pins: Asked = { service: "EXAM_PIN", recipient: null, ref: "epin:9001", key: "user1:pin_1" };
const REQUEST_ID = "202612230915aabbccddeeff0011";
const vt: Asked = { ...topup, ref: REQUEST_ID };

type Case = [string, string, number, unknown, Asked, OrderAnswer["verdict"], Partial<OrderAnswer>?];

const run = (cases: Case[]) => {
  for (const [name, provider, http, body, asked, verdict, more] of cases) {
    it(name, () => {
      const answer = readAnswer(provider, { http, body }, asked);
      assert.equal(answer.verdict, verdict);
      for (const [key, value] of Object.entries(more ?? {})) {
        assert.deepEqual(answer[key as keyof OrderAnswer], value, key);
      }
    });
  }
};

describe("Alrahuz and the sites built like it", () => {
  run([
    ["delivered, with what it cost us", "alrahuz", 200, { id: 9001, Status: "successful", mobile_number: "08030000000", plan_amount: "₦1,230.0" }, data, "delivered", { cost: 1230 }],
    ["delivered, the number written with a country code", "alrahuz", 200, { id: 9001, Status: "successful", mobile_number: "+2348030000000" }, data, "delivered"],
    ["delivered, though the reply names no order", "gladtidings", 200, { Status: "successful" }, data, "delivered"],
    ["failed", "alrahuz", 200, { id: 9001, Status: "failed" }, data, "failed"],
    ["failed, for an airtime order", "alrahuz", 200, { id: "9001", Status: "Failed", mobile_number: "08030000000" }, topup, "failed"],
    ["\"unsuccessful\" is not \"successful\"", "semz", 200, { id: 9001, Status: "unsuccessful" }, data, "failed"],
    ["still being worked on", "alrahuz", 200, { id: 9001, Status: "processing" }, data, "working"],
    ["\"complete\"", "alrahuz", 200, { id: 9001, Status: "Complete" }, data, "delivered"],
    ["\"declined\"", "alrahuz", 200, { id: 9001, Status: "declined" }, data, "failed"],
    ["\"rejected\"", "alrahuz", 200, { id: 9001, Status: "rejected" }, topup, "failed"],
    ["our key was refused: that says nothing about the order", "alrahuz", 401, { detail: "Invalid token." }, data, "no_answer"],
    ["our key was refused, in a reply that looks fine", "alrahuz", 200, { status: "failed", message: "Invalid token" }, data, "no_answer"],
    ["the page was not found", "alrahuz", 404, { detail: "Not found." }, topup, "no_answer"],
    ["too many questions", "alrahuz", 429, { detail: "Request was throttled." }, data, "no_answer"],
    ["their server broke while saying failed", "alrahuz", 500, { id: 9001, Status: "failed" }, data, "no_answer"],
    ["a web page instead of an answer", "alrahuz", 200, "<html>Checking your browser</html>", data, "no_answer"],
    ["an empty reply", "alrahuz", 200, null, data, "no_answer"],
    ["a word we do not know", "alrahuz", 200, { id: 9001, Status: "resolved" }, data, "no_answer"],
    ["two words that disagree", "alrahuz", 200, { id: 9001, Status: "successful", status: "failed" }, data, "no_answer"],
    ["the order of another number", "alrahuz", 200, { id: 9001, Status: "successful", mobile_number: "08099999999" }, topup, "no_answer"],
    ["a refused order of another number", "alrahuz", 200, { id: 9001, Status: "failed", mobile_number: "08099999999" }, data, "no_answer"],
    ["the order inside an envelope", "easyaccess", 200, { status: "success", data: { id: 9001, status: "failed", phone: "08030000000" } }, data, "failed"],
    ["an envelope that only says the question went well", "easyaccess", 200, { status: "success", data: { id: 9001, status: "pending" } }, data, "working"],
    ["an envelope around an order that does not say how it went", "easyaccess", 200, { status: "success", data: { id: 9001, phone: "08030000000" } }, data, "no_answer"],
    ["electricity with its token", "alrahuz", 200, { id: 9001, Status: "successful", meter_number: "45012345678", customer_phone: "08011112222", token: "1234-5678-9012-3456-7890", paid_amount: 5050 }, bill, "delivered", { token: "1234-5678-9012-3456-7890", cost: 5050 }],
    ["electricity for another meter", "alrahuz", 200, { id: 9001, Status: "successful", meter_number: "99912345678" }, bill, "no_answer"],
    ["exam pins", "alrahuz", 200, { id: 9001, Status: "successful", pins: [{ serial: "WRN100", pin: "456" }, { serial: "WRN101", pin: "789" }] }, pins, "delivered", { token: "Serial WRN100, Pin 456 | Serial WRN101, Pin 789" }],
    ["exam pins next to a product code", "alrahuz", 200, { id: 9001, Status: "successful", data: [{ code: "WAEC", pin: "456", serial: "W1" }] }, pins, "delivered", { token: "Serial W1, Pin 456" }],
    ["exam pins as plain text", "alrahuz", 200, { id: 9001, Status: "successful", pins: "456, 789" }, pins, "delivered", { token: "456 | 789" }],
  ]);
});

describe("whose order a reply is about", () => {
  const ours = (body: unknown, asked: Asked) => Boolean(readAnswer("alrahuz", { http: 200, body }, asked).ours);
  it("ours, by the number", () => assert.equal(ours({ id: 9001, Status: "successful", mobile_number: "08030000000" }, data), true));
  it("ours, by our own reference", () => assert.equal(ours({ id: 9001, Status: "successful", pins: "456", customer_ref: "user1:pin_1" }, pins), true));
  it("unknown, when it names neither", () => assert.equal(ours({ id: 9001, Status: "successful" }, data), false));
  it("the id it was asked by proves nothing", () => assert.equal(ours({ id: 9001, Status: "successful", pins: "456" }, pins), false));
});

describe("VTpass", () => {
  const reply = (status: string, more = {}) => ({ code: "000", content: { transactions: { status, unique_element: "08030000000", total_amount: 19.3, ...more } }, requestId: REQUEST_ID });
  run([
    ["delivered", "vtpass", 200, reply("delivered"), vt, "delivered", { cost: 19.3 }],
    ["delivered, with a token", "vtpass", 200, { ...reply("delivered", { unique_element: "45012345678" }), purchased_code: "Token : 26362054405982757802" }, { ...bill, ref: REQUEST_ID }, "delivered", { token: "Token : 26362054405982757802" }],
    ["delivered, with exam pins", "vtpass", 200, { ...reply("delivered", { unique_element: "" }), cards: [{ Serial: "WRN1", Pin: "22" }] }, { ...pins, ref: REQUEST_ID }, "delivered", { token: "Serial WRN1, Pin 22" }],
    ["initiated", "vtpass", 200, reply("initiated"), vt, "working"],
    ["processed, but it failed", "vtpass", 200, reply("failed"), vt, "failed"],
    ["processed, with a word we do not know", "vtpass", 200, reply("held"), vt, "no_answer"],
    ["for another number", "vtpass", 200, reply("delivered", { unique_element: "08099999999" }), vt, "no_answer"],
    ["099 still processing", "vtpass", 200, { code: "099" }, vt, "working"],
    ["016 failed", "vtpass", 200, { code: "016", response_description: "TRANSACTION FAILED" }, vt, "failed"],
    ["040 reversed", "vtpass", 200, { code: "040" }, vt, "failed"],
    ["091 not processed, not charged", "vtpass", 200, { code: "091" }, vt, "failed"],
    ["015 our reference was never used", "vtpass", 200, { code: "015", response_description: "INVALID REQUEST ID" }, vt, "not_found"],
    ["015 for a reference that is not ours", "vtpass", 200, { code: "015" }, { ...vt, ref: "17415980564672211596777904" }, "no_answer"],
    ["087 wrong key", "vtpass", 200, { code: "087" }, vt, "no_answer"],
    ["083 system error", "vtpass", 200, { code: "083" }, vt, "no_answer"],
    ["044 ask support", "vtpass", 200, { code: "044" }, vt, "no_answer"],
  ]);
});

describe("ClubKonnect", () => {
  const ck: Asked = { ...topup, ref: "7788" };
  run([
    ["200 completed", "clubkonnect", 200, { orderid: "7788", statuscode: "200", status: "ORDER_COMPLETED", mobilenumber: "08030000000", amountcharged: "97" }, ck, "delivered", { cost: 97 }],
    ["200 completed, spelled as in the newer guide", "clubkonnect", 200, { orderId: "7788", statusCode: 200, status: "ORDER_COMPLETED" }, ck, "delivered"],
    ["201 completed, but the network never replied", "clubkonnect", 200, { statuscode: "201", status: "ORDER_COMPLETED" }, ck, "working"],
    ["completed without a code", "clubkonnect", 200, { status: "ORDER_COMPLETED" }, ck, "no_answer"],
    ["100 received", "clubkonnect", 200, { statuscode: "100", status: "ORDER_RECEIVED" }, ck, "working"],
    ["300 waiting for the network", "clubkonnect", 200, { statuscode: "300", status: "ORDER_PROCESSING" }, ck, "working"],
    ["600 on hold", "clubkonnect", 200, { statuscode: "600", status: "ORDER_ONHOLD" }, ck, "working"],
    ["513 cancelled", "clubkonnect", 200, { statuscode: "513", status: "ORDER_CANCELLED" }, ck, "failed"],
    ["521 already ended, without saying how", "clubkonnect", 200, { statuscode: "521", status: "ORDER_CANCELLED" }, ck, "no_answer"],
    ["400 wrong key", "clubkonnect", 200, { statuscode: "400", status: "ORDER_ERROR" }, ck, "no_answer"],
    ["for another number", "clubkonnect", 200, { statuscode: "200", status: "ORDER_COMPLETED", mobilenumber: "08099999999" }, ck, "no_answer"],
  ]);
});

describe("Gsubz and DataGifting", () => {
  const gs: Asked = { ...data, ref: "user1:buy_1" };
  run([
    ["Gsubz delivered", "gsubz", 200, { code: 200, status: "TRANSACTION_SUCCESSFUL", content: { requestID: "user1:buy_1" } }, gs, "delivered"],
    ["Gsubz failed", "gsubz", 200, { status: "TRANSACTION_FAILED", content: { requestID: "user1:buy_1" } }, gs, "failed"],
    ["Gsubz pending", "gsubz", 200, { status: "TRANSACTION_PENDING" }, gs, "working"],
    ["Gsubz refused the question", "gsubz", 200, { status: "FAILED", description: "Invalid API key" }, gs, "no_answer"],
    ["DataGifting delivered", "datagifting", 200, { status: "success", ref: "9001" }, data, "delivered"],
    ["DataGifting failed", "datagifting", 200, { status: "failed", ref: "9001" }, data, "failed"],
  ]);
});

describe("an order looked up in the provider's own list", () => {
  const before = { id: "9000", recipient: "08031111111" };
  const row = (id: number, mobile_number: string, Status = "successful", more = {}) => ({ id, mobile_number, Status, plan: 7, plan_amount: "230.0", ...more });
  const near = { before, taken: new Set<string>(), rivals: { earlier: 0, later: 0 } };
  const lost: Asked = { ...data, ref: "" };
  const list = (rows: unknown[]) => ({ count: rows.length, results: rows });

  it("finds it by our own reference, whatever else is there", () => {
    const answer = findInList([row(9003, "08030000000"), row(9002, "08030000000", "failed", { customer_ref: "user1:buy_1" })], lost, { ...near, rivals: { earlier: 1, later: 1 } });
    assert.deepEqual([answer.verdict, answer.providerRef], ["failed", "9002"]);
  });

  it("finds it by its number, among the orders made since", () => {
    const answer = findInList(list([row(9003, "08034444444"), row(9002, "08030000000"), row(9000, "08031111111")]), lost, near);
    assert.deepEqual([answer.verdict, answer.providerRef, answer.cost], ["delivered", "9002", 230]);
  });

  it("says never received only when the list plainly covers that moment", () => {
    const rows = [row(9003, "08034444444"), row(9000, "08031111111"), row(8999, "08030000000")];
    assert.equal(findInList(rows, lost, near).verdict, "not_found");
    assert.equal(findInList(list(rows), lost, near).verdict, "not_found");
    assert.equal(findInList(rows, lost, { ...near, rivals: { earlier: 1, later: 0 } }).verdict, "not_found", "neither of two arrived");
  });

  const unclear: [string, unknown, Partial<typeof near> & { after?: typeof before }, Asked?][] = [
    ["the list does not reach back far enough", [row(9003, "08034444444"), row(9002, "08035555555")], {}],
    ["no earlier order to compare with", [row(9003, "08034444444"), row(9002, "08030000000")], { before: undefined }],
    ["the earlier order shows another number", [row(9003, "08034444444"), row(9000, "08036666666")], {}],
    ["the oldest come first, so the newest may be on another page", [row(8999, "08034444444"), row(9000, "08031111111")], {}],
    ["two orders fit", [row(9003, "08030000000"), row(9002, "08030000000"), row(9000, "08031111111")], {}],
    ["another waiting order would fit too", [row(9002, "08030000000"), row(9000, "08031111111")], { rivals: { earlier: 0, later: 1 } }],
    ["a newer row shows no number at all", [{ id: 9002, Status: "successful" }, row(9000, "08031111111")], {}],
    ["the same number, another plan", [row(9002, "08030000000"), row(9000, "08031111111")], {}, { ...lost, plan: "8" }],
    ["a word we do not know", [row(9002, "08030000000", "resolved"), row(9000, "08031111111")], {}],
    ["the only one for this number came after our next order", [row(9005, "08030000000"), row(9004, "08037777777"), row(9000, "08031111111")], { after: { id: "9004", recipient: "08037777777" } }],
    ["ids that are not numbers", [{ ...row(0, "08037777777"), id: "TX-C" }, { ...row(0, "08030000000"), id: "TX-B" }, { ...row(0, "08031111111"), id: "TX-A" }], { before: { id: "TX-A", recipient: "08031111111" }, after: { id: "TX-C", recipient: "08037777777" } }],
    ["rows without numbers", [{ id: 9002, Status: "successful" }, { id: 9000, Status: "successful" }], {}],
    ["an empty list", [], {}],
    ["not a list", { detail: "Invalid token." }, {}],
  ];
  for (const [name, body, more, asked] of unclear) {
    it(`gives no answer: ${name}`, () => {
      assert.equal(findInList(body, asked ?? lost, { ...near, ...more }).verdict, "no_answer");
    });
  }

  it("covers that moment when a later order of ours is listed as well", () => {
    const rows = [row(8999, "08034444444"), row(9000, "08031111111"), row(9004, "08037777777")];
    assert.equal(findInList(rows, lost, { ...near, after: { id: "9004", recipient: "08037777777" } }).verdict, "not_found");
  });

  it("gives two lost orders to one number a row each, in the order they were made", () => {
    const rows = [row(9003, "08030000000", "failed"), row(9002, "08030000000"), row(9000, "08031111111")];
    const first = findInList(rows, lost, { ...near, rivals: { earlier: 0, later: 1 } });
    const second = findInList(rows, lost, { ...near, rivals: { earlier: 1, later: 0 } });
    assert.deepEqual([first.verdict, first.providerRef], ["delivered", "9002"]);
    assert.deepEqual([second.verdict, second.providerRef], ["failed", "9003"]);
  });

  it("goes by the id when the provider gave one", () => {
    const known: Asked = { ...lost, ref: "9002" };
    const rows = [row(9005, "08030000000"), row(9002, "08030000000", "failed"), row(8999, "08034444444")];
    const answer = findInList(rows, known, { taken: new Set(), rivals: { earlier: 1, later: 3 } });
    assert.deepEqual([answer.verdict, answer.providerRef], ["failed", "9002"]);
    const airtime = findInList(rows, { ...known, service: "AIRTIME", ref: "topup:9002" }, near);
    assert.deepEqual([airtime.verdict, airtime.providerRef], ["failed", "topup:9002"]);
  });

  it("never calls an order missing that the provider has given an id", () => {
    const known: Asked = { ...lost, ref: "9002" };
    assert.equal(findInList([row(9003, "08034444444"), row(9000, "08031111111")], known, near).verdict, "no_answer");
    assert.equal(findInList([row(9002, "08036666666"), row(9000, "08031111111")], known, near).verdict, "no_answer", "another number");
  });

  it("knows which rows are for our number, to check whose they are", () => {
    const rows = [row(9003, "08034444444"), row(9002, "+2348030000000"), row(9001, "08030000000")];
    assert.deepEqual(idsFor(list(rows), lost), ["9002", "9001"]);
    assert.deepEqual(idsFor(rows, { ...lost, service: "AIRTIME" }), ["topup:9002", "topup:9001"]);
    assert.deepEqual(idsFor("<html>", lost), []);
  });

  it("never gives one row to two orders", () => {
    const rows = [row(9002, "08030000000"), row(9000, "08031111111")];
    assert.equal(findInList(rows, lost, { ...near, taken: new Set(["9002"]) }).verdict, "not_found");
  });

  it("compares the airtime bought, not the price", () => {
    const rows = [row(9002, "08030000000", "successful", { amount: "500", paid_amount: "485" }), row(9000, "08031111111")];
    const airtime = { ...lost, service: "AIRTIME" as const };
    assert.deepEqual([findInList(rows, { ...airtime, value: 500 }, near).verdict, findInList(rows, { ...airtime, value: 500 }, near).providerRef], ["delivered", "topup:9002"]);
    assert.equal(findInList(rows, { ...airtime, value: 200 }, near).verdict, "no_answer");
  });

  it("is not put off by how a list writes the plan or the amount", () => {
    const one = (more: object) => [row(9002, "08030000000", "successful", more), row(9000, "08031111111")];
    assert.equal(findInList(one({ plan: "1.5GB SME, 30 days" }), lost, near).verdict, "delivered");
    const airtime = { ...lost, service: "AIRTIME" as const, value: 1000 };
    assert.equal(findInList(one({ amount: "₦1,000.00" }), airtime, near).verdict, "delivered");
    assert.equal(findInList(one({ amount: "₦1,500.00" }), airtime, near).verdict, "no_answer");
  });
});
