import {
  createBillsRouter,
  createRouter,
  normalizeNetwork,
  normalizeProductType,
} from "@/vendor/api-router-data/index.js";
import type {
  BillOrderResult,
  BillsRouter,
  BillsRouterConfig,
  DataRouter,
  Network as EngineNetwork,
  ProductType as EngineProductType,
  ProviderConfigBase,
  ProviderId,
  PurchaseResult,
  RouterConfig,
} from "@/vendor/api-router-data/index.js";
import type { AuthScheme } from "@/vendor/api-router-data/types.js";
import type { IdempotencyStore } from "@/vendor/api-router-data/orders/idempotency.js";
import type { BillsIdempotencyStore } from "@/vendor/api-router-data/bills/idempotency.js";
import { getRedis } from "@/lib/redis";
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

function createDistributedIdempotencyStore<T>(prefix: string): {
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
      const rk = `vtu-idem:${prefix}:${key}`;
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
      const rk = `vtu-idem:${prefix}:${key}`;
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
      const rk = `vtu-idem:${prefix}:${key}`;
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
      const rk = `vtu-idem:${prefix}:${key}`;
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
  return { providers };
}

function buildBillsConfig(): BillsRouterConfig | null {
  if (!masterEnabled()) return null;
  const config: BillsRouterConfig = {
    providers: {
      vtpass: {
        enabled: providerOn(
          "VTPASS_BILLS_ENABLED",
          "VTPASS_API_KEY",
          "VTPASS_SECRET_KEY"
        ),
        baseUrl: process.env.VTPASS_BASE_URL?.trim() || "https://vtpass.com/api",
        apiKey: process.env.VTPASS_API_KEY?.trim() || undefined,
        secretKey: process.env.VTPASS_SECRET_KEY?.trim() || undefined,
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
  return any ? config : null;
}

let dataEngine: DataRouter | null = null;
let billsEngine: BillsRouter | null = null;
const dataIdemStore: IdempotencyStore =
  createDistributedIdempotencyStore<PurchaseResult>("data");
const billsIdemStore: BillsIdempotencyStore =
  createDistributedIdempotencyStore<BillOrderResult>("bills");

function getDataEngine(): DataRouter | null {
  if (dataEngine) return dataEngine;
  try {
    const config = buildDataConfig();
    if (!config) return null;
    dataEngine = createRouter(config, { idempotency: dataIdemStore });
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

function billResult(
  r: BillOrderResult,
  amount: number,
  latencyMs: number
): VTUResult {
  if (r.ok && r.status === "success") {
    return {
      success: true,
      providerRef: r.providerRef,
      token: r.token,
      pin: r.pins && r.pins.length ? r.pins.join(" | ") : undefined,
      customerName: r.customerName,
      costNgn: r.priceNgn ?? amount,
      latencyMs,
      raw: {
        engineProvider: r.providerId,
        attempts: r.attempts,
      },
    };
  }
  const ambiguous = r.status === "pending";
  return fail(
    ambiguous
      ? "Order is still processing with the network provider. We will confirm delivery shortly."
      : r.message || "Provider failed",
    latencyMs,
    {
      retryable: !ambiguous,
      ambiguous,
      providerRef: r.providerRef,
      costNgn: r.priceNgn,
      raw: {
        engineProvider: r.providerId,
        providerRef: r.providerRef,
        status: r.status,
        attempts: r.attempts,
      },
    }
  );
}

/** Requery a previously ambiguous/pending order for cron reconciliation. */
export async function requeryVtuOrder(opts: {
  service: string;
  engineProvider: string;
  providerRef: string;
}): Promise<{
  status: "success" | "pending" | "failed" | "unknown";
  message?: string;
  raw?: unknown;
}> {
  if (opts.service === "DATA") {
    const engine = getDataEngine();
    if (!engine) return { status: "unknown", message: "Data engine not configured" };
    return engine.getStatus(opts.engineProvider as ProviderId, opts.providerRef);
  }
  const bills = getBillsEngine();
  if (!bills) return { status: "unknown", message: "Bills engine not configured" };
  return bills.getStatus(
    opts.engineProvider as "vtpass" | "clubkonnect",
    opts.providerRef
  );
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
      const order = await engine.purchase({
        network,
        size: sizeMb,
        validityDays,
        productType,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
        maxPriceNgn: input.amount,
      });

      if (!order.ok || order.status !== "success") {
        const ambiguous = order.status === "pending";
        return fail(
          ambiguous
            ? "Order is still processing with the network provider. We will confirm delivery shortly."
            : order.message || "Data delivery failed",
          Date.now() - t0,
          {
            retryable: !ambiguous,
            ambiguous,
            providerRef: order.providerRef,
            costNgn: order.priceNgn,
            raw: {
              engineProvider: order.providerId,
              providerRef: order.providerRef,
              status: order.status,
              attempts: order.attempts,
            },
          }
        );
      }

      return {
        success: true,
        providerRef: order.providerRef,
        costNgn: order.priceNgn,
        latencyMs: Date.now() - t0,
        raw: {
          engineProvider: order.providerId,
          planCode: order.planCode,
          attempts: order.attempts,
        },
      };
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Data engine error",
        Date.now() - t0
      );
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
    try {
      const order = await bills.buyAirtime({
        network,
        phone: input.phone,
        amount: input.amount,
        idempotencyKey: input.idempotencyKey,
      });
      return billResult(order, input.amount, Date.now() - t0);
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
  },

  async buyToken(input: BuyTokenInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Electricity fulfillment is temporarily unavailable", Date.now() - t0);
    }
    try {
      const order = await bills.buyElectricity({
        disco: input.disco,
        meter: input.meter,
        meterType: input.meterType ?? "prepaid",
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      });
      return billResult(order, input.amount, Date.now() - t0);
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
  },

  async buyCable(input: BuyCableInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Cable TV fulfillment is temporarily unavailable", Date.now() - t0);
    }
    try {
      const order = await bills.buyCable({
        biller: input.biller,
        smartCard: input.smartCard,
        packageCode: input.packageCode,
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      });
      return billResult(order, input.amount, Date.now() - t0);
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
  },

  async buyExamPin(input: BuyExamPinInput): Promise<VTUResult> {
    const t0 = Date.now();
    const bills = getBillsEngine();
    if (!bills) {
      return fail("Exam PIN fulfillment is temporarily unavailable", Date.now() - t0);
    }
    try {
      const order = await bills.buyExamPin({
        biller: input.biller,
        quantity: input.quantity,
        amount: input.amount,
        phone: input.phone,
        idempotencyKey: input.idempotencyKey,
      });
      return billResult(order, input.amount, Date.now() - t0);
    } catch (e) {
      return fail(
        e instanceof Error ? e.message : "Bills engine error",
        Date.now() - t0
      );
    }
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
    const ready = Boolean(getDataEngine() || getBillsEngine());
    return { ok: ready, latencyMs: Date.now() - t0 };
  },
};
