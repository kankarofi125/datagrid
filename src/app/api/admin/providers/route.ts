import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { getClientIp } from "@/lib/rate-limit";
import {
  getRouterDiagnostics,
  testDataRouteQuote,
} from "@/lib/vtu/router-data";
import { getPremblyWalletStatus } from "@/lib/identity/prembly";

export async function GET(req: Request) {
  const { error } = await adminGate();
  if (error) return error;

  const url = new URL(req.url);
  const probe = url.searchParams.get("probe") === "1";

  const [dbData, engine, prembly] = await Promise.all([
    cached(
      CacheKeys.adminProviders(),
      async () => {
        const [providers, logs, plans] = await Promise.all([
          prisma.provider.findMany({ orderBy: { priority: "asc" } }),
          prisma.providerLog.findMany({
            orderBy: { createdAt: "desc" },
            take: 40,
            include: { provider: true },
          }),
          prisma.plan.findMany({
            where: { isActive: true },
            orderBy: [{ network: { code: "asc" } }, { retailPrice: "asc" }],
            take: 120,
            select: {
              id: true,
              providerCode: true,
              name: true,
              type: true,
              sizeMb: true,
              validityDays: true,
              retailPrice: true,
              network: { select: { code: true, name: true } },
            },
          }),
        ]);

        return {
          providers: providers.map((provider) => ({
            id: provider.id,
            code: provider.code,
            name: provider.name,
            role: provider.role,
            priority: provider.priority,
            isActive: provider.isActive,
            successRate: Number(provider.successRate),
            lastHealth: provider.lastHealth,
          })),
          logs: logs.map((log) => ({
            id: log.id,
            provider: log.provider.code,
            action: log.action,
            success: log.success,
            latencyMs: log.latencyMs,
            error: log.error,
            createdAt: log.createdAt,
          })),
          samplePlans: plans.map((plan) => ({
            id: plan.id,
            code: plan.providerCode || plan.id,
            name: plan.name,
            type: plan.type,
            sizeMb: plan.sizeMb,
            validityDays: plan.validityDays,
            price: Number(plan.retailPrice),
            networkCode: plan.network.code,
            networkName: plan.network.name,
          })),
        };
      },
      { ttl: CacheTTL.realtime, tags: [CacheTags.admin] }
    ),
    getRouterDiagnostics(
      probe
        ? { refreshData: true, probeBills: true }
        : { autoProbeIfCold: true }
    ),
    getPremblyWalletStatus({ forceRefresh: probe }),
  ]);

  return privateJson({ ...dbData, engine, prembly });
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  const before = await prisma.provider.findUnique({ where: { id } });
  if (!before) return privateJson({ error: "Not found" }, { status: 404 });

  const data: {
    isActive?: boolean;
    priority?: number;
    role?: "PRIMARY" | "FALLBACK";
  } = {};
  if (body.isActive != null) data.isActive = Boolean(body.isActive);
  if (body.priority != null) {
    const p = Number(body.priority);
    if (!Number.isInteger(p) || p < 0 || p > 1000) {
      return privateJson(
        { error: "priority must be an integer between 0 and 1000" },
        { status: 400 }
      );
    }
    data.priority = p;
  }
  if (body.role !== undefined) {
    if (body.role !== "PRIMARY" && body.role !== "FALLBACK") {
      return privateJson({ error: "Invalid role" }, { status: 400 });
    }
    data.role = body.role;
  }

  const after = await prisma.provider.update({ where: { id }, data });

  // Only audit non-secret provider metadata (never Provider.config or baseUrl).
  await writeAudit({
    actorId: session!.userId,
    action: "PROVIDER_UPDATE",
    entityType: "Provider",
    entityId: id,
    ip: getClientIp(req),
    before: {
      code: before.code,
      isActive: before.isActive,
      priority: before.priority,
      role: before.role,
    },
    after: {
      code: after.code,
      isActive: after.isActive,
      priority: after.priority,
      role: after.role,
    },
  });
  await invalidate(CacheTags.admin, true).catch(() => {});

  return privateJson({ ok: true });
}

export async function POST(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "health");

  if (action === "health") {
    const { runProviderHealthChecks } = await import("@/lib/provider-health");
    const [result, engine, prembly] = await Promise.all([
      runProviderHealthChecks(),
      getRouterDiagnostics(),
      getPremblyWalletStatus({ forceRefresh: true }),
    ]);
    return privateJson({ ok: true, ...result, engine, prembly });
  }

  if (action === "refresh_catalogs") {
    const engine = await getRouterDiagnostics({
      refreshData: true,
      forceData: true,
      probeBills: true,
    });
    await writeAudit({
      actorId: session!.userId,
      action: "PROVIDER_CATALOG_REFRESH",
      entityType: "Provider",
      entityId: "ROUTER_DATA",
      ip: getClientIp(req),
      after: {
        dataHealthy: engine.summary.dataHealthy,
        dataEnabled: engine.summary.dataEnabled,
        totalPlansCached: engine.summary.totalPlansCached,
        billsHealthy: engine.summary.billsHealthy,
        billsEnabled: engine.summary.billsEnabled,
      },
    });
    await invalidate(CacheTags.admin, true).catch(() => {});
    return privateJson({ ok: true, engine });
  }

  if (action === "quote") {
    const planId = String(body.planId || "").trim();
    if (planId) {
      const plan = await prisma.plan.findUnique({
        where: { id: planId },
        include: { network: { select: { code: true, name: true } } },
      });
      if (!plan) {
        return privateJson({ error: "Plan not found" }, { status: 404 });
      }
      const retailPrice = Number(plan.retailPrice);
      const result = await testDataRouteQuote({
        network: plan.network.code,
        sizeMb: plan.sizeMb,
        validityDays: plan.validityDays,
        planType: plan.type,
        planName: plan.name,
        maxPriceNgn: retailPrice,
      });
      const engine = await getRouterDiagnostics();
      return privateJson({
        ...result,
        retailPriceNgn: retailPrice,
        planMeta: {
          id: plan.id,
          code: plan.providerCode || plan.id,
          name: plan.name,
          type: plan.type,
          networkCode: plan.network.code,
          sizeMb: plan.sizeMb,
          validityDays: plan.validityDays,
        },
        engine,
      });
    }

    const network = String(body.network || "").trim();
    const sizeMb = Number(body.sizeMb || 0);
    const validityDays = Number(body.validityDays || 0);
    const planType = String(body.planType || "CG").trim();
    const maxPriceNgn =
      body.maxPriceNgn != null && Number.isFinite(Number(body.maxPriceNgn))
        ? Number(body.maxPriceNgn)
        : undefined;
    if (!network || sizeMb <= 0 || validityDays <= 0) {
      return privateJson(
        { error: "planId or valid network/sizeMb/validityDays required" },
        { status: 400 }
      );
    }
    const result = await testDataRouteQuote({
      network,
      sizeMb,
      validityDays,
      planType,
      maxPriceNgn,
    });
    const engine = await getRouterDiagnostics();
    return privateJson({ ...result, engine });
  }

  if (action === "simulate_failure") {
    const provider = await prisma.provider.findUnique({
      where: { code: "ROUTER_DATA" },
    });
    if (provider) {
      await prisma.providerLog.create({
        data: {
          providerId: provider.id,
          action: "simulate_failure",
          success: false,
          error: "Admin-triggered failure simulation",
          latencyMs: 12,
        },
      });
      await writeAudit({
        actorId: session!.userId,
        action: "PROVIDER_FAIL_SIM",
        entityType: "Provider",
        entityId: provider.id,
        ip: getClientIp(req),
      });
      await invalidate(CacheTags.admin, true).catch(() => {});
    }
    return privateJson({ ok: true, simulated: true });
  }

  return privateJson({ error: "Unknown action" }, { status: 400 });
}
