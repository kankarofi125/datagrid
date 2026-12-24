import type { TxService } from "@prisma/client";
import {
  createBillsRouter,
  createRouter,
  normalizeNetwork,
  normalizeProductType,
} from "@/vendor/api-router-data/index.js";
import type {
  BillOrderResult,
  BillsProviderHealth,
  BillsProviderId,
  BillsRouter,
  BillsRouterConfig,
  CatalogStore,
  DataRouter,
  Network as EngineNetwork,
  ProductType as EngineProductType,
  ProviderConfigBase,
  ProviderDiagnosticSnapshot,
  ProviderId,
  ProviderPlan,
  PurchaseResult,
  QuoteResult,
  RouterConfig,
} from "@/vendor/api-router-data/index.js";
import type { AuthScheme } from "@/vendor/api-router-data/types.js";
import type { IdempotencyStore } from "@/vendor/api-router-data/orders/idempotency.js";
import type { BillsIdempotencyStore } from "@/vendor/api-router-data/bills/idempotency.js";
import { getRedis, redisEnabled } from "@/lib/redis";
import { cablePackagesForOrder, matchCablePackage } from "./alrahuz-prices";
import { readAnswer, type Asked, type OrderAnswer } from "./order-answer";
import { orderFetch, withNote, type OrderNote } from "./order-fetch";
import type {
  BuyAirtimeInput,
  BuyCableInput,
  BuyDataInput,
  BuyExamPinInput,
  BuyTokenInput,
  ValidateIUCInput,
  ValidateMeterInput,
  VTUProvider,
  VTUResult,
} from "./types";

const CODE = "ROUTER_DATA";
const IDEM_TTL_SEC = 24 * 60 * 60;
const MAX_LOCAL_IDEM = 2000;
const CATALOG_KEY_PREFIX = "vtu-catalog:v1:";
const DIAG_SNAPSHOT_KEY = "vtu-diag:snapshot:v1";
const DIAG_SNAPSHOT_TTL_SEC = 90;
const BILLS_HEALTH_TTL_MS = 60 * 1000;
/** Nobody waits for the answer to a question about an order, and there may be many to ask. */
const ASK_TIMEOUT_MS = 8 * 1000;

const DATA_PROVIDER_LABELS: Record<ProviderId, string> = {
  alrahuz: "Alrahuz Data",
  gladtidings: "Gladtidings Data",
  gsubz: "Gsubz",
  peyflex: "Peyflex",
  easyaccess: "Easy Access",
  semz: "Semz Data",
  datagifting: "DataGifting",
};

const BILLS_PROVIDER_LABELS: Record<BillsProviderId, string> = {
  alrahuz: "Alrahuz Data",
  vtpass: "VTpass",
  clubkonnect: "ClubKonnect",
};

const DEFAULT_BILLS_ORDER: BillsProviderId[] = [
  "alrahuz",
  "vtpass",
  "clubkonnect",
];

function parseBillsOrder(): BillsProviderId[] {
  const raw = (process.env.BILLS_PROVIDER_ORDER || "").trim();
  if (!raw) return [...DEFAULT_BILLS_ORDER];
  const valid = new Set<BillsProviderId>(DEFAULT_BILLS_ORDER);
  const parsed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase() as BillsProviderId)
    .filter((s) => valid.has(s));
  if (parsed.length === 0) return [...DEFAULT_BILLS_ORDER];
  // Append any omitted rails so failover still has the full chain.
  return [...new Set<BillsProviderId>([...parsed, ...DEFAULT_BILLS_ORDER])];
}

function sanitizeDiagnosticError(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw
    .replace(
      /([?&](?:APIKey|UserID|api_?key|token|secret|password)=)[^&\s]+/gi,
      "$1[REDACTED]"
    )
    .replace(/\b(Bearer|Token)\s+[A-Za-z0-9._-]+/gi, "$1 [REDACTED]")
    .slice(0, 300);
}

/**
 * Shared Upstash Redis catalog store for serverless instances.
 * Strips raw upstream blobs so each provider's catalog stays compact in Redis.
 */
function createDistributedCatalogStore(): CatalogStore {
  return {
    async get(providerId: ProviderId): Promise<ProviderPlan[] | null> {
      const redis = getRedis();
      if (!redis) return null;
      try {
        const cached = await redis.get<ProviderPlan[]>(
          `${CATALOG_KEY_PREFIX}${providerId}`
        );
        return Array.isArray(cached) && cached.length > 0 ? cached : null;
      } catch {
        return null;
      }
    },
    async set(
      providerId: ProviderId,
      plans: ProviderPlan[],
      ttlMs: number
    ): Promise<void> {
      const redis = getRedis();
      if (!redis || plans.length === 0) return;
      const compact: ProviderPlan[] = plans.map((p) => ({
        providerId: p.providerId,
        planCode: p.planCode,
        network: p.network,
        sizeMb: p.sizeMb,
        validityDays: p.validityDays,
        productType: p.productType,
        priceNgn: p.priceNgn,
        ...(p.label ? { label: p.label } : {}),
      }));
      const ttlSec = Math.max(30, Math.round(ttlMs / 1000));
      try {
        await redis.set(`${CATALOG_KEY_PREFIX}${providerId}`, compact, {
          ex: ttlSec,
        });
      } catch {
        // Non-fatal: in-memory cache still holds the catalog.
      }
    },
    async delete(providerId: ProviderId): Promise<void> {
      const redis = getRedis();
      if (!redis) return;
      try {
        await redis.del(`${CATALOG_KEY_PREFIX}${providerId}`);
      } catch {
        // Non-fatal
      }
    },
  };
}

const idemKey = (engine: "data" | "bills", key: string) => `vtu-idem:${engine}:${key}`;

function createDistributedIdempotencyStore<T>(prefix: "data" | "bills"): {
  get(key: string): Promise<T | undefined>;
  set(key: string, value: T): Promise<void>;
  setIfAbsent(key: string, value: T): Promise<boolean>;
  delete(key: string): Promise<void>;
} {
  const local = new Map<string, { value: T; exp: number }>();

  function prune(now: number) {
    if (local.size < MAX_LOCAL_IDEM) return;
    for (const [k, v] of local) {
      if (v.exp <= now) local.delete(k);
    }
    if (local.size >= MAX_LOCAL_IDEM) {
      const first = local.keys().next().value;
      if (first) local.delete(first);
    }
  }

  return {
    async get(key: string) {
      const rk = idemKey(prefix, key);
      const redis = getRedis();
      if (redis) {
        try {
          const hit = await redis.get<T>(rk);
          return hit ?? undefined;
        } catch {
          // fallback
        }
      }
      const entry = local.get(rk);
      if (!entry) return undefined;
      if (entry.exp <= Date.now()) {
        local.delete(rk);
        return undefined;
      }
      return entry.value;
    },
    async set(key: string, value: T) {
      const rk = idemKey(prefix, key);
      const redis = getRedis();
      if (redis) {
        try {
          await redis.set(rk, value, { ex: IDEM_TTL_SEC });
          return;
        } catch {
          // fallback
        }
      }
      const now = Date.now();
      prune(now);
      local.set(rk, { value, exp: now + IDEM_TTL_SEC * 1000 });
    },
    async setIfAbsent(key: string, value: T) {
      const rk = idemKey(prefix, key);
      const redis = getRedis();
      if (redis) {
        try {
          const res = await redis.set(rk, value, { nx: true, ex: IDEM_TTL_SEC });
          return res === "OK";
        } catch {
          // fallback
        }
      }
      const now = Date.now();
      prune(now);
      const existing = local.get(rk);
      if (existing && existing.exp > now) return false;
      local.set(rk, { value, exp: now + IDEM_TTL_SEC * 1000 });
      return true;
    },
    async delete(key: string) {
      const rk = idemKey(prefix, key);
      local.delete(rk);
      const redis = getRedis();
      if (redis) {
        await redis.del(rk).catch(() => {});
      }
    },
  };
}

function masterEnabled(): boolean {
  const v = (process.env.ROUTER_DATA_ENABLED || "").trim().toLowerCase();
  return v !== "0" && v !== "false";
}

function providerTimeoutMs(): number {
  const raw = Number(process.env.ROUTER_DATA_TIMEOUT_MS || "15000");
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 15000;
}

/**
 * Explicit non-empty *_ENABLED flag wins ("1"/"true" enables, "0"/"false" disables).
 * Blank *_ENABLED="" is treated as unset, and all required credentials must be present.
 */
function providerOn(flagName: string, ...requiredEnvNames: string[]): boolean {
  const raw = (process.env[flagName] || "").trim().toLowerCase();
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return (
    requiredEnvNames.length > 0 &&
    requiredEnvNames.every((k) => Boolean(process.env[k]?.trim()))
  );
}

function msorg(
  prefix: string,
  defaultBase: string,
  tokenKey: string
): ProviderConfigBase {
  return {
    enabled: providerOn(`${prefix}_ENABLED`, tokenKey),
    baseUrl: process.env[`${prefix}_BASE_URL`]?.trim() || defaultBase,
    apiToken: process.env[tokenKey]?.trim() || undefined,
    timeoutMs: providerTimeoutMs(),
  };
}

/** The engines' line to their providers, which also tells a lost order from a refused one. */
function lineTo(providers: Record<string, { baseUrl?: string } | undefined>): typeof fetch {
  return orderFetch(
    Object.fromEntries(Object.entries(providers).map(([id, provider]) => [id, provider?.baseUrl]))
  );
}

function buildDataConfig(): RouterConfig | null {
  if (!masterEnabled()) return null;
  const providers: RouterConfig["providers"] = {
    alrahuz: msorg("ALRAHUZ", "https://alrahuzdata.com.ng", "ALRAHUZ_TOKEN"),
    gladtidings: msorg(
      "GLADTIDINGS",
      "https://www.gladtidingsdata.com",
      "GLADTIDINGS_TOKEN"
    ),
    easyaccess: {
      enabled: providerOn("EASYACCESS_ENABLED", "EASYACCESS_TOKEN"),
      baseUrl:
        process.env.EASYACCESS_BASE_URL?.trim() || "https://easyaccessapi.com.ng",
      apiToken: process.env.EASYACCESS_TOKEN?.trim() || undefined,
      authScheme:
        (process.env.EASYACCESS_AUTH?.trim().toLowerCase() as AuthScheme) ||
        "bearer",
      timeoutMs: providerTimeoutMs(),
    },
    gsubz: {
      enabled: providerOn("GSUBZ_ENABLED", "GSUBZ_API_KEY"),
      baseUrl: process.env.GSUBZ_BASE_URL?.trim() || "https://api.gsubz.com",
      apiKey: process.env.GSUBZ_API_KEY?.trim() || undefined,
      timeoutMs: providerTimeoutMs(),
    },
    peyflex: {
      enabled: providerOn("PEYFLEX_ENABLED", "PEYFLEX_TOKEN"),
      baseUrl:
        process.env.PEYFLEX_BASE_URL?.trim() || "https://client.peyflex.com.ng",
      apiToken: process.env.PEYFLEX_TOKEN?.trim() || undefined,
      timeoutMs: providerTimeoutMs(),
    },
    semz: msorg("SEMZ", "https://semzdata.com.ng", "SEMZ_TOKEN"),
    datagifting: {
      enabled: providerOn("DATAGIFTING_ENABLED", "DATAGIFTING_API_KEY"),
      baseUrl:
        process.env.DATAGIFTING_BASE_URL?.trim() || "https://v6.datagifting.com.ng",
      apiKey: process.env.DATAGIFTING_API_KEY?.trim() || undefined,
      timeoutMs: providerTimeoutMs(),
    },
  };
  if (!Object.values(providers).some((p) => p?.enabled)) return null;
  return { providers, fetchFn: lineTo(providers) };
}

function alrahuzBillsEnabled(): boolean {
  const raw = (process.env.ALRAHUZ_BILLS_ENABLED || "").trim().toLowerCase();
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return providerOn("ALRAHUZ_ENABLED", "ALRAHUZ_TOKEN");
}

export function alrahuzSellsBills(): boolean {
  return (
    masterEnabled() && alrahuzBillsEnabled() && Boolean(process.env.ALRAHUZ_TOKEN?.trim())
  );
}

function buildBillsConfig(): BillsRouterConfig | null {
  if (!masterEnabled()) return null;
  const config: BillsRouterConfig = {
    order: parseBillsOrder(),
    providers: {
      alrahuz: {
        enabled: alrahuzBillsEnabled(),
        baseUrl:
          process.env.ALRAHUZ_BASE_URL?.trim() || "https://alrahuzdata.com.ng",
        apiToken: process.env.ALRAHUZ_TOKEN?.trim() || undefined,
        timeoutMs: providerTimeoutMs(),
      },
      vtpass: {
        enabled: providerOn(
          "VTPASS_BILLS_ENABLED",
          "VTPASS_API_KEY",
          "VTPASS_SECRET_KEY"
        ),
        baseUrl: process.env.VTPASS_BASE_URL?.trim() || "https://vtpass.com/api",
        apiKey: process.env.VTPASS_API_KEY?.trim() || undefined,
        secretKey: process.env.VTPASS_SECRET_KEY?.trim() || undefined,
        publicKey: process.env.VTPASS_PUBLIC_KEY?.trim() || undefined,
        timeoutMs: providerTimeoutMs(),
      },
      clubkonnect: {
        enabled: providerOn(
          "CLUBKONNECT_BILLS_ENABLED",
          "CLUBKONNECT_USER_ID",
          "CLUBKONNECT_API_KEY"
        ),
        baseUrl:
          process.env.CLUBKONNECT_BASE_URL?.trim() ||
          "https://www.nellobytesystems.com",
        userId: process.env.CLUBKONNECT_USER_ID?.trim() || undefined,
        apiKey: process.env.CLUBKONNECT_API_KEY?.trim() || undefined,
        timeoutMs: providerTimeoutMs(),
      },
    },
  };
  const any = Object.values(config.providers).some((p) => p?.enabled);
  return any ? { ...config, fetchFn: lineTo(config.providers) } : null;
}

/** Whether any provider key is set up, so that prices can be read at all. */
export function anyProviderConnected(): boolean {
  return Boolean(buildDataConfig() || buildBillsConfig());
}

let dataEngine: DataRouter | null = null;
let billsEngine: BillsRouter | null = null;
let lastBillsHealth: { at: number; rows: BillsProviderHealth[] } | null = null;
const dataIdemStore: IdempotencyStore =
  createDistributedIdempotencyStore<PurchaseResult>("data");
const billsIdemStore: BillsIdempotencyStore =
  createDistributedIdempotencyStore<BillOrderResult>("bills");
const dataCatalogStore: CatalogStore = createDistributedCatalogStore();

function getDataEngine(): DataRouter | null {
  if (dataEngine) return dataEngine;
  try {
    const config = buildDataConfig();
    if (!config) return null;
    dataEngine = createRouter(config, {
      idempotency: dataIdemStore,
      catalogStore: dataCatalogStore,
    });
    return dataEngine;
  } catch (e) {
    console.error("[router-data] data engine init failed", e);
    return null;
  }
}

function getBillsEngine(): BillsRouter | null {
  if (billsEngine) return billsEngine;
  try {
    const config = buildBillsConfig();
    if (!config) return null;
    billsEngine = createBillsRouter(config, { idempotency: billsIdemStore });
    return billsEngine;
  } catch (e) {
    console.error("[router-data] bills engine init failed", e);
    return null;
  }
}

const cableEngines = new Map<string, BillsRouter>();

/**
 * The bills engine told exactly which Alrahuz package to buy. Left alone it breaks ties
 * between package names on the amount charged, so a new selling price could deliver a
 * different package. Null skips Alrahuz and lets the next provider try. All engines
 * share one idempotency store.
 */
function cableEngine(key: string, packageId: string | null): BillsRouter | null {
  const cacheKey = `${key}=${packageId ?? "skip"}`;
  const existing = cableEngines.get(cacheKey);
  if (existing) return existing;
  const config = buildBillsConfig();
  if (!config?.providers.alrahuz) return null;
  config.providers.alrahuz = packageId
    ? { ...config.providers.alrahuz, packageIds: { [key]: packageId } }
    : { ...config.providers.alrahuz, enabled: false };
  const engine = createBillsRouter(config, { idempotency: billsIdemStore });
  cableEngines.set(cacheKey, engine);
  return engine;
}

/** The engine for one cable order, and why Alrahuz is left out of it, if it is. */
async function engineForCable(
  input: BuyCableInput
): Promise<{ bills: BillsRouter | null; skipped?: string }> {
  const bills = getBillsEngine();
  if (!bills || !alrahuzSellsBills()) return { bills };

  const biller = input.biller.toUpperCase();
  const key = `${biller}:${input.packageCode.toUpperCase()}`;
  const skip = (skipped: string) => ({ bills: cableEngine(key, null), skipped });

  const packages = await cablePackagesForOrder();
  if (packages.length === 0) return skip("Alrahuz's package list could not be read");
  const found = matchCablePackage(packages, biller, input.packageCode);
  if (!found) return skip(`Alrahuz has no package like ${key}`);
  if (found.price !== null && found.price > input.amount) {
    return skip(`Alrahuz price ₦${found.price} exceeds charged ₦${input.amount}`);
  }
  return { bills: cableEngine(key, found.id) };
}

function mapNetwork(code: string): EngineNetwork {
  const c = code.trim().toLowerCase();
  if (c === "ninemobile") return "9mobile";
  return normalizeNetwork(c);
}

/**
 * Webapp Plan.type → engine product type. Explicit DB plan types (SME, CG, SME2,
 * GIFTING) always win so admin renames of plan display labels cannot break routing.
 */
function mapProductType(planType?: string, planName?: string): EngineProductType {
  const t = (planType || "").trim().toUpperCase();
  if (t === "SME") return "sme";
  if (t === "CG") return "cg";
  if (t === "SME2") return "sme2";
  if (t === "GIFTING") return "gifting";
  return normalizeProductType(planName || planType || undefined);
}

function fail(
  error: string,
  latencyMs: number,
  extra?: Partial<VTUResult>
): VTUResult {
  return { success: false, error, latencyMs, ...extra };
}

const STILL_WORKING =
  "Order is still processing with the network provider. We will confirm delivery shortly.";

/** An order that left, with everything needed to ask about it later. */
function stillOpen(
  order: Partial<PurchaseResult | BillOrderResult>,
  latencyMs: number,
  note: OrderNote
): VTUResult {
  return fail(STILL_WORKING, latencyMs, {
    retryable: false,
    ambiguous: true,
    providerRef: order.providerRef ?? note.sent?.ref,
    raw: {
      engineProvider: note.sent?.provider ?? order.providerId,
      status: "pending",
      attempts: order.attempts,
      costNgn: order.priceNgn,
      ...("planCode" in order ? { planCode: order.planCode } : null),
    },
  });
}

/** The engine broke off. Once an order has left, only the provider knows how it went. */
function brokeOff(e: unknown, latencyMs: number, note: OrderNote): VTUResult {
  if (note.sent) {
    console.error("[router-data] engine broke off after an order left", e);
    return stillOpen({}, latencyMs, note);
  }
  return fail(e instanceof Error ? e.message : "Provider engine error", latencyMs);
}

function dataResult(order: PurchaseResult, latencyMs: number, note: OrderNote = {}): VTUResult {
  if (order.status === "pending" || (!order.ok && note.sent?.taken)) return stillOpen(order, latencyMs, note);
  if (!order.ok || order.status !== "success") {
    return fail(order.message || "Data delivery failed", latencyMs, {
      retryable: true,
      providerRef: order.providerRef,
      costNgn: order.priceNgn,
      raw: { attempts: order.attempts },
    });
  }
  return {
    success: true,
    providerRef: order.providerRef,
    costNgn: order.priceNgn,
    latencyMs,
    raw: {
      engineProvider: order.providerId,
      planCode: order.planCode,
      attempts: order.attempts,
    },
  };
}

function billResult(
  order: BillOrderResult,
  amount: number,
  latencyMs: number,
  note: OrderNote = {}
): VTUResult {
  if (order.status === "pending" || (!order.ok && note.sent?.taken)) return stillOpen(order, latencyMs, note);
  if (!order.ok || order.status !== "success") {
    return fail(order.message || "Provider failed", latencyMs, {
      retryable: true,
      providerRef: order.providerRef,
      costNgn: order.priceNgn,
      raw: { attempts: order.attempts },
    });
  }
  return {
    success: true,
    providerRef: order.providerRef,
    token: order.token,
    pin: order.pins && order.pins.length ? order.pins.join(" | ") : undefined,
    customerName: order.customerName,
    costNgn: order.priceNgn ?? amount,
    latencyMs,
    raw: {
      engineProvider: order.providerId,
      attempts: order.attempts,
    },
  };
}

async function buyBill(
  t0: number,
  amount: number,
  buy: () => Promise<BillOrderResult>
): Promise<VTUResult> {
  const note: OrderNote = {};
  try {
    return billResult(await withNote(note, buy), amount, Date.now() - t0, note);
  } catch (e) {
    return brokeOff(e, Date.now() - t0, note);
  }
}

/** Asks one provider how an order went. Never throws: silence is "no_answer". */
export async function askAbout(provider: string, asked: Asked): Promise<OrderAnswer> {
  const note: OrderNote = { timeoutMs: ASK_TIMEOUT_MS };
  await withNote(note, async () =>
    asked.service === "DATA"
      ? getDataEngine()?.getStatus(provider as ProviderId, asked.ref)
      : getBillsEngine()?.getStatus(provider as BillsProviderId, asked.ref)
  ).catch(() => {});
  return note.reply
    ? readAnswer(provider, note.reply, asked)
    : { verdict: "no_answer", said: "no reply" };
}

/** The sites built like Alrahuz show everything sent with our key, newest first. */
const LISTS: Partial<Record<TxService, string>> = {
  DATA: "data",
  AIRTIME: "topup",
  ELECTRICITY: "billpayment",
  CABLE: "cablesub",
};
const HAS_LISTS = new Set(["alrahuz", "gladtidings", "semz"]);

/** A provider's list of our orders, or null when it has none or cannot be read. */
export async function readOrderList(provider: string, service: TxService): Promise<unknown> {
  const page = HAS_LISTS.has(provider) ? LISTS[service] : undefined;
  const providers: Record<string, { enabled?: boolean; baseUrl?: string; apiToken?: string } | undefined> =
    (service === "DATA" ? buildDataConfig() : buildBillsConfig())?.providers ?? {};
  const site = providers[provider];
  if (!page || !site?.enabled || !site.baseUrl || !site.apiToken) return null;
  try {
    const res = await fetch(`${site.baseUrl.replace(/\/+$/, "")}/api/${page}/`, {
      headers: { Authorization: `Token ${site.apiToken}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Every provider an order of this kind can have gone to. */
export function providersFor(service: TxService): string[] {
  const providers = (service === "DATA" ? buildDataConfig() : buildBillsConfig())?.providers ?? {};
  return Object.entries(providers).flatMap(([id, provider]) => (provider?.enabled ? [id] : []));
}

/**
 * What the engine still knows about an order whose outcome was never saved, because the
 * purchase was cut off. "never_sent" is only said when the shared memory has no trace of it.
 */
export async function recallOrder(
  service: TxService,
  key: string,
  amount: number
): Promise<VTUResult | "never_sent" | "unknown"> {
  const isData = service === "DATA";
  const saved = isData ? await dataIdemStore.get(key) : await billsIdemStore.get(key);
  if (!saved) {
    const traces = await getRedis()?.exists(idemKey(isData ? "data" : "bills", key)).catch(() => 1);
    return traces === 0 ? "never_sent" : "unknown";
  }
  if (!saved.providerId) return "unknown";
  return isData ? dataResult(saved as PurchaseResult, 0) : billResult(saved as BillOrderResult, amount, 0);
}

export type WholesalerStatus = "HEALTHY" | "DEGRADED" | "IDLE" | "DISABLED";

export type DataWholesalerDiagnostic = {
  providerId: ProviderId;
  label: string;
  enabled: boolean;
  planCount: number;
  fetchedAt: number | null;
  balanceNgn: number | null;
  lastError: string | null;
  coolingDownUntil: number | null;
  latencyMs: number | null;
  status: WholesalerStatus;
};

export type BillsWholesalerDiagnostic = {
  providerId: BillsProviderId;
  label: string;
  priority: number;
  enabled: boolean;
  ok: boolean;
  domains: string[];
  latencyMs: number | null;
  balanceNgn: number | null;
  error: string | null;
  status: WholesalerStatus;
};

export type RouterDiagnostics = {
  masterEnabled: boolean;
  redisCatalogCache: boolean;
  data: DataWholesalerDiagnostic[];
  bills: BillsWholesalerDiagnostic[];
  summary: {
    dataEnabled: number;
    dataHealthy: number;
    totalPlansCached: number;
    billsEnabled: number;
    billsHealthy: number;
  };
};

function classifyDataStatus(snap: ProviderDiagnosticSnapshot): WholesalerStatus {
  if (!snap.enabled) return "DISABLED";
  if (snap.lastError) return "DEGRADED";
  if (snap.planCount > 0) return "HEALTHY";
  return "IDLE";
}

function defaultDisabledDataDiagnostics(): DataWholesalerDiagnostic[] {
  return (Object.keys(DATA_PROVIDER_LABELS) as ProviderId[]).map(
    (providerId) => ({
      providerId,
      label: DATA_PROVIDER_LABELS[providerId],
      enabled: false,
      planCount: 0,
      fetchedAt: null,
      balanceNgn: null,
      lastError: null,
      coolingDownUntil: null,
      latencyMs: null,
      status: "DISABLED",
    })
  );
}

/**
 * Live diagnostic snapshot of every configured data and bills wholesaler.
 * Read-only: fetches catalogs and wallet balances only — never places orders.
 * Shares snapshots across Vercel serverless instances via Upstash Redis.
 */
export async function getRouterDiagnostics(opts?: {
  refreshData?: boolean;
  forceData?: boolean;
  probeBills?: boolean;
  autoProbeIfCold?: boolean;
}): Promise<RouterDiagnostics> {
  const redis = getRedis();
  const explicitProbe = Boolean(
    opts?.refreshData || opts?.forceData || opts?.probeBills
  );

  // Across Vercel serverless lambdas, serve the recent Redis snapshot on plain reads
  // instead of returning a cold IDLE/empty state.
  if (!explicitProbe && redis) {
    try {
      const cachedSnap = await redis.get<RouterDiagnostics>(DIAG_SNAPSHOT_KEY);
      if (cachedSnap && cachedSnap.data && cachedSnap.bills) {
        return cachedSnap;
      }
    } catch {
      // Fall through to in-memory / live probe
    }
  }

  const engine = getDataEngine();
  const bills = getBillsEngine();

  const shouldProbeData =
    Boolean(opts?.refreshData) ||
    (Boolean(opts?.autoProbeIfCold) &&
      Boolean(engine) &&
      engine!.getDiagnostics().every((d) => !d.enabled || d.planCount === 0));

  const shouldProbeBills =
    Boolean(opts?.probeBills) ||
    (Boolean(opts?.autoProbeIfCold) && Boolean(bills) && !lastBillsHealth);

  if (engine && shouldProbeData) {
    await engine
      .refreshCatalogs({ force: opts?.forceData === true })
      .catch(() => ({}));
  }

  let dataRows: DataWholesalerDiagnostic[] = engine
    ? engine.getDiagnostics().map((snap) => ({
        providerId: snap.providerId,
        label: DATA_PROVIDER_LABELS[snap.providerId] || snap.providerId,
        enabled: snap.enabled,
        planCount: snap.planCount,
        fetchedAt: snap.fetchedAt,
        balanceNgn: snap.balanceNgn,
        lastError: sanitizeDiagnosticError(snap.lastError),
        coolingDownUntil: snap.coolingDownUntil,
        latencyMs: snap.latencyMs,
        status: classifyDataStatus(snap),
      }))
    : defaultDisabledDataDiagnostics();

  let billProbes: BillsProviderHealth[] | null = null;
  if (bills) {
    const stale =
      !lastBillsHealth || Date.now() - lastBillsHealth.at > BILLS_HEALTH_TTL_MS;
    if (shouldProbeBills || (shouldProbeData && stale)) {
      try {
        const rows = await bills.checkHealth();
        lastBillsHealth = { at: Date.now(), rows };
        billProbes = rows;
      } catch {
        billProbes = lastBillsHealth?.rows ?? null;
      }
    } else if (lastBillsHealth) {
      billProbes = lastBillsHealth.rows;
    }
  }

  const billsCfg = buildBillsConfig();
  const billsOrder = billsCfg?.order ?? parseBillsOrder();
  let billsRows: BillsWholesalerDiagnostic[] = billsOrder.map(
    (providerId, idx) => {
      const enabled = Boolean(billsCfg?.providers[providerId]?.enabled);
      const probe = billProbes?.find((r) => r.providerId === providerId);
      const defaultDomains =
        providerId === "clubkonnect"
          ? ["airtime", "electricity", "cable"]
          : ["airtime", "electricity", "cable", "exampin"];
      const priority = idx + 1;
      if (!enabled) {
        return {
          providerId,
          label: BILLS_PROVIDER_LABELS[providerId],
          priority,
          enabled: false,
          ok: false,
          domains: defaultDomains,
          latencyMs: null,
          balanceNgn: null,
          error: null,
          status: "DISABLED",
        };
      }
      if (!probe) {
        return {
          providerId,
          label: BILLS_PROVIDER_LABELS[providerId],
          priority,
          enabled: true,
          ok: false,
          domains: defaultDomains,
          latencyMs: null,
          balanceNgn: null,
          error: null,
          status: "IDLE",
        };
      }
      return {
        providerId,
        label: BILLS_PROVIDER_LABELS[providerId],
        priority,
        enabled: true,
        ok: probe.ok,
        domains: probe.domains,
        latencyMs: probe.latencyMs,
        balanceNgn: probe.balanceNgn,
        error: sanitizeDiagnosticError(probe.error),
        status: probe.ok ? "HEALTHY" : "DEGRADED",
      };
    }
  );

  // Alrahuz data & bills share the exact same wallet — mirror live balance between both cards.
  const alrBillBal =
    billsRows.find((b) => b.providerId === "alrahuz")?.balanceNgn ?? null;
  const alrDataBal =
    dataRows.find((d) => d.providerId === "alrahuz")?.balanceNgn ?? null;
  const sharedAlrBal = alrBillBal ?? alrDataBal;
  if (sharedAlrBal != null) {
    dataRows = dataRows.map((d) =>
      d.providerId === "alrahuz" && d.balanceNgn == null
        ? { ...d, balanceNgn: sharedAlrBal }
        : d
    );
    billsRows = billsRows.map((b) =>
      b.providerId === "alrahuz" && b.balanceNgn == null
        ? { ...b, balanceNgn: sharedAlrBal }
        : b
    );
  }

  const dataEnabled = dataRows.filter((d) => d.enabled).length;
  const dataHealthy = dataRows.filter(
    (d) => d.enabled && d.planCount > 0
  ).length;
  const totalPlansCached = dataRows.reduce((s, d) => s + d.planCount, 0);
  const billsEnabled = billsRows.filter((b) => b.enabled).length;
  const billsHealthy = billsRows.filter((b) => b.enabled && b.ok).length;

  const snapshot: RouterDiagnostics = {
    masterEnabled: masterEnabled(),
    redisCatalogCache: redisEnabled(),
    data: dataRows,
    bills: billsRows,
    summary: {
      dataEnabled,
      dataHealthy,
      totalPlansCached,
      billsEnabled,
      billsHealthy,
    },
  };

  if ((shouldProbeData || shouldProbeBills) && redis) {
    await redis
      .set(DIAG_SNAPSHOT_KEY, snapshot, { ex: DIAG_SNAPSHOT_TTL_SEC })
      .catch(() => {});
  }

  return snapshot;
}

/** Read-only route simulation for Admin diagnostics (never debits or purchases). */
export async function testDataRouteQuote(input: {
  network: string;
  sizeMb: number;
  validityDays: number;
  planType?: string;
  planName?: string;
  maxPriceNgn?: number;
}): Promise<{
  ok: boolean;
  latencyMs: number;
  quote?: QuoteResult;
  error?: string;
}> {
  const t0 = Date.now();
  const engine = getDataEngine();
  if (!engine) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      error: "Data router engine is not configured",
    };
  }
  let network: EngineNetwork;
  try {
    network = mapNetwork(input.network);
  } catch {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      error: `Unsupported network "${input.network}"`,
    };
  }
  const productType = mapProductType(input.planType, input.planName);
  try {
    const quote = await engine.quote({
      network,
      size: input.sizeMb,
      validityDays: input.validityDays,
      productType,
      maxPriceNgn: input.maxPriceNgn,
    });
    return {
      ok: Boolean(quote.selected),
      latencyMs: Date.now() - t0,
      quote,
      error: quote.error,
    };
  } catch (e) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      error:
        sanitizeDiagnosticError(
          e instanceof Error ? e.message : "Quote simulation failed"
        ) || "Quote simulation failed",
    };
  }
}

export const RouterDataProvider: VTUProvider = {
  code: CODE,

  async buyData(input: BuyDataInput): Promise<VTUResult> {
    const t0 = Date.now();
    const engine = getDataEngine();
    if (!engine) {
      return fail(
        "Data fulfillment is temporarily unavailable",
        Date.now() - t0
      );
    }

    let network: EngineNetwork;
    try {
      network = mapNetwork(input.network);
    } catch {
      return fail(
        `Unsupported network "${input.network}"`,
        Date.now() - t0
      );
    }
    const productType = mapProductType(input.planType, input.planName);
    const sizeMb = Number(input.sizeMb || 0);
    const validityDays = Number(input.validityDays || 0);
    if (
      !Number.isFinite(sizeMb) ||
      sizeMb <= 0 ||
      !Number.isFinite(validityDays) ||
      validityDays <= 0
    ) {
      return fail("Plan configuration incomplete", Date.now() - t0);
    }

    const note: OrderNote = {};
    try {
      const quote = await engine.quote({
        network,
        size: sizeMb,
        validityDays,
        productType,
      });
      const selected = quote.selected;
      if (!selected) {
        return fail(
          "This data plan is currently unavailable. Please pick another plan.",
          Date.now() - t0
        );
      }
      if (selected.priceNgn > input.amount) {
        console.warn("[router-data] margin guard rejected plan", {
          network,
          sizeMb,
          validityDays,
          productType,
          costNgn: selected.priceNgn,
          chargedNgn: input.amount,
        });
        return fail(
          "This plan is temporarily unavailable due to rate updates. Please try another plan.",
          Date.now() - t0
        );
      }

      // Pass hard price ceiling so failover never buys from a more expensive provider at a loss.
      const order = await withNote(note, () =>
        engine.purchase({
          network,
          size: sizeMb,
          validityDays,
          productType,
          phone: input.phone,
          idempotencyKey: input.idempotencyKey,
          maxPriceNgn: input.amount,
        })
      );
      return dataResult(order, Date.now() - t0, note);
    } catch (e) {
      return brokeOff(e, Date.now() - t0, note);
    }
  },

  async buyAirtime(input: BuyAirtimeInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Airtime fulfillment is temporarily unavailable", Date.now() - t0);
    }
    let network: EngineNetwork;
    try {
      network = mapNetwork(input.network);
    } catch {
      return fail(`Unsupported network "${input.network}"`, Date.now() - t0);
    }
    return buyBill(t0, input.amount, () =>
      bills.buyAirtime({
        network,
        phone: input.phone,
        amount: input.amount,
        idempotencyKey: input.idempotencyKey,
      })
    );
  },

  async buyToken(input: BuyTokenInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Electricity fulfillment is temporarily unavailable", Date.now() - t0);
    }
    return buyBill(t0, input.amount, () =>
      bills.buyElectricity({
        disco: input.disco,
        meter: input.meter,
        meterType: input.meterType ?? "prepaid",
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      })
    );
  },

  async buyCable(input: BuyCableInput): Promise<VTUResult> {
    const t0 = Date.now();
    const { bills, skipped } = await engineForCable(input);
    if (!bills) {
      return fail("Cable TV fulfillment is temporarily unavailable", Date.now() - t0);
    }
    return buyBill(t0, input.amount, async () => {
      const order = await bills.buyCable({
        biller: input.biller,
        smartCard: input.smartCard,
        packageCode: input.packageCode,
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      });
      if (!skipped) return order;
      const attempts = order.attempts ?? [];
      return {
        ...order,
        message: attempts.length > 0 ? order.message : skipped,
        attempts: [
          { providerId: "alrahuz", ok: false, status: "failed", message: skipped },
          ...attempts,
        ],
      };
    });
  },

  async buyExamPin(input: BuyExamPinInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Exam PIN fulfillment is temporarily unavailable", Date.now() - t0);
    }
    return buyBill(t0, input.amount, () =>
      bills.buyExamPin({
        biller: input.biller,
        quantity: input.quantity,
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      })
    );
  },

  async validateMeter(input: ValidateMeterInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Electricity validation is temporarily unavailable", Date.now() - t0);
    }
    try {
      const res = await bills.validateMeter({
        disco: input.disco,
        meter: input.meter,
        meterType: input.meterType,
      });
      if (!res.ok) return fail(res.message || "Meter validation failed", Date.now() - t0);
      return {
        success: true,
        customerName: res.customerName,
        latencyMs: Date.now() - t0,
        raw: res.raw,
      };
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
  },

  async validateIUC(input: ValidateIUCInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Cable validation is temporarily unavailable", Date.now() - t0);
    }
    try {
      const res = await bills.validateIUC({
        biller: input.biller,
        smartCard: input.smartCard,
      });
      if (!res.ok) return fail(res.message || "IUC validation failed", Date.now() - t0);
      return {
        success: true,
        customerName: res.customerName,
        latencyMs: Date.now() - t0,
        raw: res.raw,
      };
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
  },

  async status() {
    const t0 = Date.now();
    if (!getDataEngine() && !getBillsEngine()) {
      return {
        ok: false,
        latencyMs: Date.now() - t0,
        detail: "no provider credentials configured",
      };
    }
    const diag = await getRouterDiagnostics({
      refreshData: true,
      probeBills: true,
    });
    const { dataEnabled, dataHealthy, billsEnabled, billsHealthy } =
      diag.summary;
    const dataOk = dataEnabled === 0 || dataHealthy > 0;
    const billsOk = billsEnabled === 0 || billsHealthy > 0;
    const ok = (dataHealthy > 0 || billsHealthy > 0) && dataOk && billsOk;
    const issues = [
      ...diag.data
        .filter((d) => d.enabled && d.lastError)
        .map((d) => `${d.providerId}: ${d.lastError}`),
      ...diag.bills
        .filter((b) => b.enabled && !b.ok)
        .map((b) => `${b.providerId}: ${b.error || "unreachable"}`),
    ];
    const detail = issues.length
      ? `data ${dataHealthy}/${dataEnabled}, bills ${billsHealthy}/${billsEnabled} — ${issues.join("; ")}`
      : `data ${dataHealthy}/${dataEnabled} (${diag.summary.totalPlansCached} plans), bills ${billsHealthy}/${billsEnabled}`;
    return { ok, latencyMs: Date.now() - t0, detail };
  },
};
