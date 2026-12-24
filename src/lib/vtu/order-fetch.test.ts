import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import { createBillsRouter, createRouter } from "@/vendor/api-router-data/index.js";
import type { BillsProviderId, ProviderId } from "@/vendor/api-router-data/index.js";
import { orderFetch, withNote, type OrderNote } from "./order-fetch";

/** The real engines, buying from a server on this computer that behaves as each test says. */
type Reply = (req: IncomingMessage, res: ServerResponse) => void;
const json = (status: number, body: unknown): Reply => (_req, res) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const hangUp: Reply = (req) => void req.socket.destroy();
const hangUpHalfway: Reply = (req, res) => {
  res.writeHead(200, { "content-type": "application/json", "content-length": "500" });
  res.write('{"Status":"succ');
  setTimeout(() => req.socket.destroy(), 20);
};
const webPage: Reply = (_req, res) => {
  res.writeHead(200, { "content-type": "text/html" });
  res.end("<html>Checking your browser</html>");
};

let base = "";
let reply: Record<string, Reply> = {};
let seen: string[] = [];
const server = createServer((req, res) => {
  const site = (req.url ?? "").split("/")[1];
  const chunks: Buffer[] = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    seen.push(`${site} ${req.method} ${(req.url ?? "").replace(/^\/\w+/, "").split("?")[0]}`);
    (reply[site] ?? json(404, {}))(req, res);
  });
});
before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());
beforeEach(() => {
  reply = {};
  seen = [];
});

let closed = ""; // nothing listens here any more
before(async () => {
  const gone = createServer();
  await new Promise<void>((done) => gone.listen(0, "127.0.0.1", done));
  closed = `http://127.0.0.1:${(gone.address() as AddressInfo).port}`;
  await new Promise((done) => gone.close(done));
});
const at = (site: string, dead: string[]) => (dead.includes(site) ? `${closed}/${site}` : `${base}/${site}`);

const PLAN = { network: "mtn", sizeMb: 1024, validityDays: 30, productType: "sme" } as const;
const PLAN_CODES: Partial<Record<ProviderId, string>> = { gsubz: "mtn_sme|plan|7", peyflex: "mtn_sme|M1" };

/** Our own side failing once the order has left: the outcome cannot be written down. */
const cannotSave = {
  get: async () => undefined,
  setIfAbsent: async () => true,
  delete: async () => {},
  set: async () => {
    throw new Error("no room left");
  },
};

async function buyData(sites: ProviderId[], dead: string[] = [], idempotency?: typeof cannotSave) {
  const bases = Object.fromEntries(sites.map((id) => [id, at(id, dead)]));
  const engine = createRouter({
    providers: Object.fromEntries(sites.map((id) => [id, { enabled: true, baseUrl: bases[id], apiToken: "t", apiKey: "k", timeoutMs: 400 }])),
    fixtureCatalogs: Object.fromEntries(sites.map((id, i) => [id, [{ providerId: id, planCode: PLAN_CODES[id] ?? "7", priceNgn: 200 + i, ...PLAN }]])),
    useFixturesOnly: true,
    fetchFn: orderFetch(bases),
  }, { idempotency });
  const note: OrderNote = {};
  const result = await withNote(note, () =>
    engine.purchase({ network: "mtn", size: 1024, validityDays: 30, productType: "sme", phone: "08030000000", idempotencyKey: `k${Math.random()}` })
  );
  return { result, note };
}

async function buyBill(sites: BillsProviderId[], kind: "airtime" | "electricity" = "airtime", dead: string[] = []) {
  const bases = Object.fromEntries(sites.map((id) => [id, at(id, dead)]));
  const engine = createBillsRouter({
    order: sites,
    providers: Object.fromEntries(sites.map((id) => [id, { enabled: true, baseUrl: bases[id], apiToken: "t", apiKey: "k", secretKey: "s", userId: "u", timeoutMs: 400 }])),
    fetchFn: orderFetch(bases),
  });
  const note: OrderNote = {};
  const idempotencyKey = `k${Math.random()}`;
  const result = await withNote(note, () =>
    kind === "airtime"
      ? engine.buyAirtime({ network: "mtn", phone: "08030000000", amount: 100, idempotencyKey })
      : engine.buyElectricity({ disco: "IKEDC", meter: "45012345678", meterType: "prepaid", amount: 1000, phone: "08030000000", idempotencyKey })
  );
  return { result, note };
}

const DATA_SITES: ProviderId[] = ["alrahuz", "gladtidings", "semz", "gsubz", "peyflex", "easyaccess", "datagifting"];
const BILL_SITES: BillsProviderId[] = ["alrahuz", "vtpass", "clubkonnect"];

describe("an order that never left", () => {
  it("data: goes to the next provider", async () => {
    reply.alrahuz = json(200, { id: 5, Status: "successful" });
    const { result, note } = await buyData(["gladtidings", "alrahuz"], ["gladtidings"]);
    assert.deepEqual([result.status, result.providerId, note.sent?.provider], ["success", "alrahuz", "alrahuz"]);
  });
  it("bills: goes to the next provider", async () => {
    reply.vtpass = json(200, { code: "000", content: { transactions: { status: "delivered" } } });
    const { result } = await buyBill(["alrahuz", "vtpass"], "airtime", ["alrahuz"]);
    assert.deepEqual([result.status, result.providerId], ["success", "vtpass"]);
  });
  it("fails plainly when nobody can be reached, so the money goes straight back", async () => {
    const data = await buyData(["alrahuz"], ["alrahuz"]);
    const bill = await buyBill(["alrahuz", "vtpass"], "airtime", ["alrahuz", "vtpass"]);
    assert.deepEqual([data.result.status, bill.result.status], ["failed", "failed"]);
    assert.deepEqual([data.note.sent, bill.note.sent], [undefined, undefined]);
  });
});

describe("an order that left, but the reply was lost", () => {
  for (const site of DATA_SITES) {
    it(`data, ${site}: waits, and buys nowhere else`, async () => {
      reply[site] = hangUp;
      const spare: ProviderId = site === "alrahuz" ? "gladtidings" : "alrahuz";
      const { result, note } = await buyData([site, spare]);
      assert.deepEqual([result.status, result.providerId, note.sent?.provider], ["pending", site, site]);
      assert.equal(seen.length, 1);
    });
  }
  for (const site of BILL_SITES) {
    for (const kind of ["airtime", "electricity"] as const) {
      it(`${kind}, ${site}: waits, and buys nowhere else`, async () => {
        reply[site] = hangUp;
        const { result, note } = await buyBill([site, ...BILL_SITES.filter((other) => other !== site)], kind);
        assert.deepEqual([result.status, result.providerId, note.sent?.provider], ["pending", site, site]);
        assert.equal(seen.length, 1);
      });
    }
  }
  it("also when it breaks off halfway", async () => {
    reply.alrahuz = hangUpHalfway;
    assert.equal((await buyData(["alrahuz", "gladtidings"])).result.status, "pending");
    assert.equal((await buyBill(["alrahuz", "vtpass"])).result.status, "pending");
  });
  it("also when it takes too long", async () => {
    reply.alrahuz = () => {};
    assert.equal((await buyData(["alrahuz", "gladtidings"])).result.status, "pending");
    assert.equal((await buyBill(["alrahuz", "vtpass"])).result.status, "pending");
  });
});

describe("an order that was taken, though our own side trips over it", () => {
  for (const Status of ["successful", "processing"]) {
    it(`${Status}: is remembered as taken, and not bought again elsewhere`, async () => {
      reply.gladtidings = json(200, { id: 5, Status });
      reply.alrahuz = json(200, { id: 6, Status: "successful" });
      const note = await buyData(["gladtidings", "alrahuz"], [], cannotSave).then(({ note }) => note, () => null);
      assert.deepEqual(seen, ["gladtidings POST /api/data/"]);
      if (note) assert.deepEqual([note.sent?.provider, note.sent?.taken], ["gladtidings", true]);
    });
  }
  it("a refused one is not taken, so the next provider gets its chance", async () => {
    reply.gladtidings = json(200, { id: 5, Status: "failed" });
    reply.alrahuz = json(200, { id: 6, Status: "successful" });
    const { result, note } = await buyData(["gladtidings", "alrahuz"]);
    assert.deepEqual([result.status, result.providerId, note.sent?.provider, note.sent?.taken], ["success", "alrahuz", "alrahuz", true]);
  });
});

describe("a reply that does not say how the order went", () => {
  const cases: [string, BillsProviderId, Reply][] = [
    ["a web page", "alrahuz", webPage],
    ["a message without a status or an id", "alrahuz", json(200, { message: "Thank you" })],
    ["VTpass 089, still processing", "vtpass", json(200, { code: "089" })],
    ["VTpass 083, system error", "vtpass", json(200, { code: "083" })],
    ["VTpass 014, this reference was used before", "vtpass", json(200, { code: "014" })],
    ["VTpass, a code they do not list", "vtpass", json(200, { code: "777" })],
    ["VTpass, processed but with a new word", "vtpass", json(200, { code: "000", content: { transactions: { status: "held" } } })],
    ["VTpass, a web page", "vtpass", webPage],
    ["ClubKonnect, received", "clubkonnect", json(200, { orderid: "7788", statuscode: "100", status: "ORDER_RECEIVED" })],
    ["ClubKonnect, on hold", "clubkonnect", json(200, { orderid: "7788", statuscode: "600", status: "ORDER_ONHOLD" })],
    ["ClubKonnect, completed but the network is silent", "clubkonnect", json(200, { orderid: "7788", statuscode: "201", status: "ORDER_COMPLETED" })],
    ["ClubKonnect 412, to be retried by them", "clubkonnect", json(200, { orderid: "7788", statuscode: "412", status: "ORDER_ERROR" })],
    ["ClubKonnect, an empty reply", "clubkonnect", json(200, {})],
  ];
  for (const [name, site, answer] of cases) {
    it(`${name}: waits, and buys nowhere else`, async () => {
      reply[site] = answer;
      const { result, note } = await buyBill([site, ...BILL_SITES.filter((other) => other !== site)]);
      assert.deepEqual([result.status, result.providerId], ["pending", site]);
      assert.equal(seen.length, 1);
      if (name.includes("ORDER") || (site === "clubkonnect" && !name.includes("empty"))) assert.equal(note.sent?.ref, "7788");
      if (site === "vtpass") assert.match(note.sent?.ref ?? "", /^\d{12}[0-9a-f]{16}$/);
    });
  }
});

describe("a plain reply is left as it is", () => {
  it("delivered", async () => {
    reply.alrahuz = json(200, { id: 9001, Status: "successful", paid_amount: "97" });
    const { result, note } = await buyBill(["alrahuz"]);
    assert.deepEqual([result.status, result.providerRef, result.priceNgn, note.sent?.provider], ["success", "topup:9001", 97, "alrahuz"]);
  });
  it("pending, with the id to ask by", async () => {
    reply.alrahuz = json(200, { id: 9001, Status: "processing" });
    const { result } = await buyBill(["alrahuz", "vtpass"]);
    assert.deepEqual([result.status, result.providerRef], ["pending", "topup:9001"]);
  });
  it("completed at ClubKonnect", async () => {
    reply.clubkonnect = json(200, { orderid: "7788", statuscode: "200", status: "ORDER_COMPLETED" });
    assert.deepEqual([(await buyBill(["clubkonnect"])).result.status], ["success"]);
  });
  const refusals: [string, BillsProviderId, Reply][] = [
    ["Alrahuz says failed", "alrahuz", json(200, { id: 9001, Status: "failed" })],
    ["Alrahuz refuses the order", "alrahuz", json(400, { error: ["Insufficient balance"] })],
    ["Alrahuz refuses it with a 200", "alrahuz", json(200, { error: "Insufficient balance" })],
    ["VTpass 016", "vtpass", json(200, { code: "016" })],
    ["VTpass 018, our balance there is low", "vtpass", json(200, { code: "018" })],
    ["ClubKonnect 417, our balance there is low", "clubkonnect", json(200, { statuscode: "417", status: "ORDER_ERROR" })],
    ["ClubKonnect, wrong key", "clubkonnect", json(200, { status: "INVALID_CREDENTIALS" })],
    ["ClubKonnect 513, cancelled", "clubkonnect", json(200, { orderid: "7788", statuscode: "513", status: "ORDER_CANCELLED" })],
  ];
  for (const [name, site, answer] of refusals) {
    it(`${name}: the next provider is tried`, async () => {
      const next = BILL_SITES.find((other) => other !== site)!;
      reply[site] = answer;
      reply[next] = next === "alrahuz" ? json(200, { id: 1, Status: "successful" }) : json(200, { code: "000", content: { transactions: { status: "delivered" } } });
      const { result } = await buyBill([site, next]);
      assert.deepEqual([result.status, result.providerId], ["success", next]);
    });
  }
});

describe("questions", () => {
  const ask = (site: string, run: (engine: ReturnType<typeof createBillsRouter>) => Promise<unknown>, note: OrderNote = {}) => {
    const bases = { [site]: `${base}/${site}` };
    const engine = createBillsRouter({ providers: { [site]: { enabled: true, baseUrl: bases[site], apiToken: "t", apiKey: "k", secretKey: "s", userId: "u", timeoutMs: 5_000 } }, fetchFn: orderFetch(bases) });
    return withNote(note, () => run(engine)).then(() => note);
  };
  it("keep the reply exactly as it came", async () => {
    reply.alrahuz = json(401, { detail: "Invalid token." });
    const note = await ask("alrahuz", (engine) => engine.getStatus("alrahuz", "topup:9001"));
    assert.deepEqual([note.reply, note.sent], [{ http: 401, body: { detail: "Invalid token." } }, undefined]);
    assert.deepEqual(seen, ["alrahuz GET /api/topup/9001"]);
  });
  it("do not pass for orders at VTpass, where both are sent the same way", async () => {
    reply.vtpass = json(200, { code: "099" });
    const note = await ask("vtpass", (engine) => engine.getStatus("vtpass", "202612230915aabbccddeeff0011"));
    assert.deepEqual([note.reply?.body, note.sent], [{ code: "099" }, undefined]);
  });
  it("give up sooner than an order would", async () => {
    reply.alrahuz = () => {};
    const started = Date.now();
    const note = await ask("alrahuz", (engine) => engine.getStatus("alrahuz", "topup:9001"), { timeoutMs: 150 });
    assert.equal(note.reply, undefined);
    assert.ok(Date.now() - started < 1_000);
  });
  it("work without anyone taking notes", async () => {
    reply.alrahuz = json(200, { ok: true });
    const res = await orderFetch({ alrahuz: `${base}/alrahuz` })(`${base}/alrahuz/api/user/`);
    assert.deepEqual([res.status, await res.json()], [200, { ok: true }]);
  });
});
