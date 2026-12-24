/**
 * Alrahuz's own price list for cable packages and exam pins. Read-only: nothing here
 * places an order. The engine reads the same reply, so ids and prices line up.
 */
import type { NetworkCode } from "@/lib/phone";

const FRESH_MS = 10 * 60 * 1000;

export type CablePackage = {
  id: string;
  cable: string;
  name: string;
  price: number | null;
};

export type AlrahuzPrices = {
  at: number;
  cable: CablePackage[];
  /** Exam body → price of one pin. Null when listed without a price. */
  exams: Record<string, number | null>;
  /** What it says about airtime, word for word. Its format is not documented. */
  airtime: Partial<Record<NetworkCode, string>>;
};

let memory: AlrahuzPrices | null = null;
let loading: Promise<AlrahuzPrices> | null = null;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function naira(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(String(value).replace(/[₦,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cableOf(raw: string): string {
  const name = raw.toUpperCase();
  if (name.includes("DSTV")) return "DSTV";
  if (name.includes("GOTV")) return "GOTV";
  if (name.includes("STARTIME")) return "STARTIMES";
  return name;
}

function readCable(body: Json): CablePackage[] {
  const list = isObject(body.Cableplan) ? body.Cableplan : body;
  const packages: CablePackage[] = [];
  for (const [key, value] of Object.entries(list)) {
    if (key.toLowerCase() === "cablename") continue;
    const rows = Array.isArray(value)
      ? value
      : isObject(value) && Array.isArray(value.plans)
        ? value.plans
        : [];
    for (const row of rows) {
      if (!isObject(row)) continue;
      const id = String(row.cableplan_id ?? row.id ?? "").trim();
      const name = String(row.package ?? row.name ?? "").trim();
      if (!id || !name) continue;
      packages.push({
        id,
        name,
        cable: cableOf(String(row.cable ?? key)),
        price: naira(row.plan_amount ?? row.amount),
      });
    }
  }
  return packages;
}

function readExams(body: Json): AlrahuzPrices["exams"] {
  if (!isObject(body.Exam)) return {};
  return Object.fromEntries(
    Object.entries(body.Exam)
      .filter(([name]) => name.trim())
      .map(([name, value]) => [
        name.trim().toUpperCase(),
        naira(isObject(value) ? value.amount : value),
      ])
  );
}

function readAirtime(body: Json): AlrahuzPrices["airtime"] {
  if (!isObject(body.topuppercentage)) return {};
  const networks: Record<string, NetworkCode> = {
    MTN: "MTN",
    GLO: "GLO",
    AIRTEL: "AIRTEL",
    "9MOBILE": "NINEMOBILE",
    ETISALAT: "NINEMOBILE",
  };
  const said: AlrahuzPrices["airtime"] = {};
  for (const [name, value] of Object.entries(body.topuppercentage)) {
    const network = networks[name.trim().toUpperCase()];
    if (!network || value == null) continue;
    const text = isObject(value)
      ? Object.entries(value)
          .filter(([, rate]) => typeof rate === "number" || typeof rate === "string")
          .map(([kind, rate]) => `${kind} ${rate}`)
          .join(", ")
      : String(value);
    if (text) said[network] = text.slice(0, 80);
  }
  return said;
}

async function get(path: string): Promise<Json> {
  const base = process.env.ALRAHUZ_BASE_URL?.trim() || "https://alrahuzdata.com.ng";
  const res = await fetch(`${base.replace(/\/+$/, "")}${path}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Token ${process.env.ALRAHUZ_TOKEN?.trim()}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Alrahuz answered ${res.status}`);
  const body: unknown = await res.json();
  if (!isObject(body)) throw new Error("Alrahuz sent an unexpected reply");
  return body;
}

/** Throws when Alrahuz cannot be read and nothing recent enough is in memory. */
export async function readAlrahuzPrices(maxAgeMs = FRESH_MS): Promise<AlrahuzPrices> {
  if (memory && Date.now() - memory.at < maxAgeMs) return memory;
  loading ??= (async () => {
    const body = await get("/api/user/");
    let cable = readCable(body);
    if (cable.length === 0) {
      cable = await get("/api/get/cable/").then(readCable, () => []);
    }
    memory = {
      at: Date.now(),
      cable,
      exams: readExams(body),
      airtime: readAirtime(body),
    };
    return memory;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/** For an order: the last list read, however old, is better than none. Empty if there is none. */
export function cablePackagesForOrder(): Promise<CablePackage[]> {
  return readAlrahuzPrices().then(
    (prices) => prices.cable,
    () => memory?.cable ?? []
  );
}

const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const MONTH = /\b(?:1 month|one month|monthly|30 days?)\b/;

/**
 * The provider's package for one of ours. It never looks at what we charge: the engine
 * would break ties on price, so raising a price could buy a customer another package.
 * "PADI" finds "DStv Padi" before "DStv Padi + ExtraView", and one month before one week.
 */
export function matchCablePackage(
  packages: CablePackage[],
  biller: string,
  code: string
): CablePackage | null {
  const wanted = words(code);
  if (!wanted) return null;
  const own = packages.filter((p) => p.cable === biller.toUpperCase());
  const byId = own.find((p) => p.id === code.trim());
  if (byId) return byId;

  let best: { row: CablePackage; extras: number; monthly: boolean } | null = null;
  for (const row of own) {
    const name = words(row.name);
    if (!` ${name} `.includes(` ${wanted} `) && !name.includes(wanted)) continue;
    const monthly = MONTH.test(name);
    const extras = name
      .replace(MONTH, " ")
      .replace(wanted, " ")
      .split(" ")
      .filter((w) => w && !/^(?:dstv|gotv|startimes?|bouquet|package|plan)$/.test(w)).length;
    if (
      !best ||
      extras < best.extras ||
      (extras === best.extras && monthly && !best.monthly)
    ) {
      best = { row, extras, monthly };
    }
  }
  return best?.row ?? null;
}
