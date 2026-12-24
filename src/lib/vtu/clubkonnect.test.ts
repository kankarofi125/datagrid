import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createBillsRouter } from "@/vendor/api-router-data/index.js";
import { createClubKonnectAdapter } from "@/vendor/api-router-data/bills/clubkonnect.js";

const BASE = "https://club.test";
const ORDER = "/APICableTVV1.asp";
const LIST = "/APICableTVPackagesV2.asp";
const pack = (id: string, amount?: unknown, name = id) => ({ PACKAGE_ID: id, PACKAGE_NAME: name, PACKAGE_AMOUNT: amount });
const company = (id: string, ...packages: object[]) => [{ ID: id, PRODUCT: packages }];
const packages = {
  TV_ID: {
    DStv: company("dstv", pack("dstv-padi", "2950"), pack("dstv-yanga", "4,200.00"), pack("dstv79", "19000")),
    GOtv: company("gotv", pack("gotv-jolli", "3300"), pack("gotv-padi", "1")),
    Startimes: company("startimes", pack("nova", "2100")),
  },
};
const order = { biller: "DSTV", smartCard: "7029608802", packageCode: "PADI", amount: 3000, phone: "08031234567", idempotencyKey: "u1:web_1" };

type Reply = object | string | Error | number;
/** ClubKonnect as `list` and `sale` answer. Writes down every address that was asked. */
function shop(list: Reply, sale: Reply = { orderid: "77", statuscode: "100", status: "ORDER_RECEIVED" }, paths = {}) {
  const calls: URL[] = [];
  const fetchFn = (async (input: string) => {
    const url = new URL(input);
    calls.push(url);
    const reply = url.pathname === ORDER ? sale : list;
    if (reply instanceof Error) throw reply;
    if (typeof reply === "number") return new Response("{}", { status: reply });
    return new Response(typeof reply === "string" ? reply : JSON.stringify(reply));
  }) as typeof fetch;
  const adapter = createClubKonnectAdapter({ enabled: true, baseUrl: BASE, userId: "CK1", apiKey: "secret", paths }, fetchFn);
  return { adapter, calls, fetchFn, sent: () => calls.filter((url) => url.pathname === ORDER) };
}

describe("ClubKonnect cable: the price is read before the order is sent", () => {
  it("sends their own package id and says what it costs them", async () => {
    const { adapter, calls, sent } = shop(packages);
    const result = await adapter.buyCable(order);
    assert.deepEqual([result.ok, result.status, result.providerRef, result.priceNgn], [true, "success", "77", 2950]);
    assert.deepEqual(calls.map((url) => url.pathname), [LIST, ORDER]);
    assert.equal(sent()[0].searchParams.get("Package"), "dstv-padi");
    assert.equal(sent()[0].searchParams.get("CableTV"), "dstv");
    assert.equal(calls[0].searchParams.get("APIKey"), null, "the list is public");
  });

  for (const [biller, packageCode, id, price] of [
    ["DSTV", "yanga", "dstv-yanga", 4200],
    ["DSTV", "DSTV-YANGA", "dstv-yanga", 4200],
    ["dstv", "dstv_79", "dstv79", 19000],
    ["GOTV", "JOLLI", "gotv-jolli", 3300],
    ["STARTIMES", "Nova", "nova", 2100],
  ] as const) {
    it(`finds ${biller} ${packageCode}`, async () => {
      const { adapter, sent } = shop(packages);
      const result = await adapter.buyCable({ ...order, biller, packageCode, amount: price });
      assert.equal(result.priceNgn, price);
      assert.equal(sent()[0].searchParams.get("Package"), id);
    });
  }

  it("understands the list in other shapes", async () => {
    for (const list of [
      { tv_id: { dstv: { id: "dstv", product: [{ package_id: "dstv-padi", package_amount: 2950 }] } } },
      { TV_ID: [{ ID: "dstv", PRODUCT: { a: pack("DStv Padi", "₦2,950") } }] },
      [{ ID: "gotv", PRODUCT: [pack("padi", "10")] }, { ID: "dstv", PRODUCT: [pack("padi", "2950")] }],
      { TV_ID: { DStv: [{ PRODUCT: [pack("dstv-padi", "2950"), pack("dstv-padi", "2950")] }] } },
    ]) {
      const { adapter } = shop(list);
      assert.equal((await adapter.buyCable(order)).priceNgn, 2950, JSON.stringify(list));
    }
  });

  const timeout = Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
  for (const [what, list, change] of [
    ["a package they do not have", packages, { packageCode: "CONFAM" }],
    ["part of a package's name", packages, { packageCode: "PAD" }],
    ["a package of another company", packages, { packageCode: "JOLLI" }],
    ["a company they do not list", packages, { biller: "SHOWMAX", packageCode: "MOBILE" }],
    ["a price above what was charged", packages, { amount: 2949.99 }],
    ["no price", { TV_ID: { DStv: company("dstv", pack("dstv-padi")) } }, {}],
    ["a price of zero", { TV_ID: { DStv: company("dstv", pack("dstv-padi", "0")) } }, {}],
    ["a price that is not a number", { TV_ID: { DStv: company("dstv", pack("dstv-padi", "call us")) } }, {}],
    ["two prices for one package", { TV_ID: { DStv: company("dstv", pack("dstv-padi", "2950"), pack("padi", "2000")) } }, {}],
    ["a web page instead of the list", "<html>Sorry</html>", {}],
    ["an empty list", {}, {}],
    ["a list that is null", "null", {}],
    ["their server broken", 500, {}],
    ["no answer in time", timeout, {}],
    ["no connection", new TypeError("fetch failed"), {}],
  ] as const) {
    it(`${what}: a plain failure, and nothing is sent`, async () => {
      const { adapter, sent } = shop(list);
      const result = await adapter.buyCable({ ...order, ...change });
      assert.deepEqual([result.ok, result.status, result.ambiguous], [false, "failed", undefined]);
      assert.equal(sent().length, 0);
    });
  }

  it("an order whose answer got lost stays open, with the price that was read", async () => {
    const { adapter } = shop(packages, timeout);
    const result = await adapter.buyCable(order);
    assert.deepEqual([result.ok, result.status, result.ambiguous, result.priceNgn], [false, "pending", true, 2950]);
  });

  it("the address of the list can be set", async () => {
    const { adapter, calls } = shop(packages, undefined, { cablePackages: "/v3/packages" });
    assert.equal((await adapter.buyCable(order)).ok, true);
    assert.equal(calls[0].pathname, "/v3/packages");
  });

  it("through the router: refused orders fail for good, and sent ones carry the price", async () => {
    const buy = (list: Reply) =>
      createBillsRouter({
        providers: { clubkonnect: { enabled: true, baseUrl: BASE, userId: "CK1", apiKey: "k" } },
        fetchFn: shop(list).fetchFn,
      }).buyCable(order);
    const refused = await buy(timeout);
    assert.deepEqual([refused.ok, refused.status], [false, "failed"]);
    const sent = await buy(packages);
    assert.deepEqual([sent.ok, sent.priceNgn], [true, 2950]);
  });
});
