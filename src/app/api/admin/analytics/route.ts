import { TxService } from "@prisma/client";
import { adminGate } from "@/lib/admin";
import { getAdminRailTelemetry } from "@/lib/admin-telemetry";
import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

/**
 * Only billable VTU fulfillment services earn provider-spread revenue.
 * Wallet deposits, P2P transfers, payouts, and refunds are tracked separately
 * so they never inflate GMV or net profit.
 */
const VTU_SERVICES = new Set<TxService>([
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
  "IDENTITY",
  "BETTING",
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** YYYY-MM-DD in Africa/Lagos (WAT, UTC+1). */
function lagosDayKey(date: Date): string {
  const wat = new Date(date.getTime() + 60 * 60 * 1000);
  return wat.toISOString().slice(0, 10);
}

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function resolveWholesaler(
  providerMetaRaw: string | null | undefined,
  providerCode: string | null | undefined
): string {
  const pm = parseJsonObject(providerMetaRaw);
  const engine =
    typeof pm?.engineProvider === "string" && pm.engineProvider.trim()
      ? pm.engineProvider.trim().toLowerCase()
      : null;
  if (engine) return engine;
  if (providerCode?.trim()) return providerCode.trim().toLowerCase();
  return "direct";
}

function resolvePlanLabel(
  service: TxService,
  metaRaw: string | null | undefined,
  networkCode: string | null | undefined,
  packageCode: string | null | undefined
): string {
  const m = parseJsonObject(metaRaw);
  const planName =
    typeof m?.planName === "string" && m.planName.trim()
      ? m.planName.trim()
      : null;
  if (planName) {
    return networkCode ? `${networkCode} · ${planName}` : planName;
  }
  if (packageCode) {
    return networkCode ? `${networkCode} · ${packageCode}` : packageCode;
  }
  if (networkCode) return `${networkCode} ${service}`;
  return service;
}

export async function GET(req: Request) {
  const { error } = await adminGate();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const rawDays = Number(searchParams.get("days") || 30);
  const days = Number.isFinite(rawDays)
    ? Math.min(90, Math.max(7, Math.trunc(rawDays)))
    : 30;

  const data = await cached(
    CacheKeys.analytics(days),
    async () => {
      const now = new Date();
      const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const prevSince = new Date(since.getTime() - days * 24 * 60 * 60 * 1000);
      const todayKey = lagosDayKey(now);

      const [
        allTx,
        prevAgg,
        users,
        agents,
        networks,
        providers,
        recent,
        newUsers,
        openDisputes,
        railSummary,
        commissionsInWindow,
        prevCommissionsAgg,
      ] = await Promise.all([
        prisma.transaction.findMany({
          where: { createdAt: { gte: since } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            orderRef: true,
            amount: true,
            cost: true,
            service: true,
            networkCode: true,
            packageCode: true,
            phone: true,
            meterNumber: true,
            smartCardNumber: true,
            meta: true,
            providerMeta: true,
            provider: { select: { code: true } },
            status: true,
            createdAt: true,
          },
        }),
        prisma.transaction.aggregate({
          where: {
            status: "DELIVERED",
            service: { in: [...VTU_SERVICES] },
            createdAt: { gte: prevSince, lt: since },
          },
          _sum: { amount: true, cost: true },
          _count: true,
        }),
        prisma.user.count(),
        prisma.user.count({ where: { role: "AGENT" } }),
        prisma.network.findMany({ orderBy: { sortOrder: "asc" } }),
        prisma.provider.findMany({ orderBy: { priority: "asc" } }),
        prisma.transaction.findMany({
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            orderRef: true,
            service: true,
            status: true,
            amount: true,
            cost: true,
            networkCode: true,
            packageCode: true,
            phone: true,
            meterNumber: true,
            smartCardNumber: true,
            meta: true,
            providerMeta: true,
            provider: { select: { code: true } },
            createdAt: true,
          },
        }),
        prisma.user.count({ where: { createdAt: { gte: since } } }),
        prisma.dispute.count({
          where: { status: { in: ["OPEN", "INVESTIGATING"] } },
        }),
        getAdminRailTelemetry(),
        prisma.commission.findMany({
          where: { createdAt: { gte: since } },
          select: { amount: true, createdAt: true },
        }),
        prisma.commission.aggregate({
          where: { createdAt: { gte: prevSince, lt: since } },
          _sum: { amount: true },
        }),
      ]);

      const vtuTx = allTx.filter((t) => VTU_SERVICES.has(t.service));
      const deliveredVtu = vtuTx.filter((t) => t.status === "DELIVERED");
      const failedVtu = vtuTx.filter(
        (t) => t.status === "FAILED" || t.status === "REFUNDED"
      ).length;

      // Wallet deposits & P2P transfers kept strictly separate from sales & profit.
      const deliveredFunding = allTx.filter(
        (t) => t.service === "WALLET_FUND" && t.status === "DELIVERED"
      );
      const walletFunding = round2(
        deliveredFunding.reduce((s, t) => s + Number(t.amount), 0)
      );
      const walletFundingCount = deliveredFunding.length;

      let gmv = 0;
      let cost = 0;
      let todaySales = 0;
      let todayCost = 0;
      let todayOrders = 0;

      const byService: Record<
        string,
        { count: number; gmv: number; cost: number; profit: number; marginPct: number }
      > = {};
      const byNetwork: Record<
        string,
        { count: number; gmv: number; cost: number; profit: number }
      > = {};
      const byProvider: Record<
        string,
        { count: number; gmv: number; cost: number; profit: number; marginPct: number }
      > = {};

      for (const t of deliveredVtu) {
        const amt = Number(t.amount);
        // If legacy row missed cost, assume break-even (cost = amt, profit = 0) instead of fake 100% profit.
        const txCost = t.cost != null ? Number(t.cost) : amt;
        const txProfit = amt - txCost;
        const wholesaler = resolveWholesaler(t.providerMeta, t.provider?.code);

        gmv += amt;
        cost += txCost;

        if (lagosDayKey(new Date(t.createdAt)) === todayKey) {
          todaySales += amt;
          todayCost += txCost;
          todayOrders += 1;
        }

        const svcKey = t.service;
        if (!byService[svcKey]) {
          byService[svcKey] = { count: 0, gmv: 0, cost: 0, profit: 0, marginPct: 0 };
        }
        byService[svcKey].count += 1;
        byService[svcKey].gmv += amt;
        byService[svcKey].cost += txCost;
        byService[svcKey].profit += txProfit;

        const netKey = t.networkCode || "OTHER";
        if (!byNetwork[netKey]) {
          byNetwork[netKey] = { count: 0, gmv: 0, cost: 0, profit: 0 };
        }
        byNetwork[netKey].count += 1;
        byNetwork[netKey].gmv += amt;
        byNetwork[netKey].cost += txCost;
        byNetwork[netKey].profit += txProfit;

        if (!byProvider[wholesaler]) {
          byProvider[wholesaler] = { count: 0, gmv: 0, cost: 0, profit: 0, marginPct: 0 };
        }
        byProvider[wholesaler].count += 1;
        byProvider[wholesaler].gmv += amt;
        byProvider[wholesaler].cost += txCost;
        byProvider[wholesaler].profit += txProfit;
      }

      for (const row of Object.values(byService)) {
        row.gmv = round2(row.gmv);
        row.cost = round2(row.cost);
        row.profit = round2(row.profit);
        row.marginPct = row.gmv > 0 ? round2((row.profit / row.gmv) * 100) : 0;
      }
      for (const row of Object.values(byNetwork)) {
        row.gmv = round2(row.gmv);
        row.cost = round2(row.cost);
        row.profit = round2(row.profit);
      }
      for (const row of Object.values(byProvider)) {
        row.gmv = round2(row.gmv);
        row.cost = round2(row.cost);
        row.profit = round2(row.profit);
        row.marginPct = row.gmv > 0 ? round2((row.profit / row.gmv) * 100) : 0;
      }

      gmv = round2(gmv);
      cost = round2(cost);
      const grossSpread = round2(gmv - cost);

      let referralCommissions = 0;
      let todayCommissions = 0;
      for (const c of commissionsInWindow) {
        const amt = Number(c.amount);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        referralCommissions += amt;
        if (lagosDayKey(new Date(c.createdAt)) === todayKey) {
          todayCommissions += amt;
        }
      }
      referralCommissions = round2(referralCommissions);
      todayCommissions = round2(todayCommissions);

      const revenue = round2(grossSpread - referralCommissions);
      const marginPct = gmv > 0 ? round2((revenue / gmv) * 100) : 0;
      const avgOrder = deliveredVtu.length > 0 ? round2(gmv / deliveredVtu.length) : 0;
      const avgProfitPerOrder =
        deliveredVtu.length > 0 ? round2(revenue / deliveredVtu.length) : 0;

      todaySales = round2(todaySales);
      todayCost = round2(todayCost);
      const todayProfit = round2(todaySales - todayCost - todayCommissions);

      const byStatus: Record<string, number> = {};
      for (const t of vtuTx) {
        byStatus[t.status] = (byStatus[t.status] || 0) + 1;
      }

      const dailyMap = new Map<
        string,
        { gmv: number; cost: number; orders: number; failed: number; revenue: number }
      >();
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        dailyMap.set(lagosDayKey(d), {
          gmv: 0,
          cost: 0,
          orders: 0,
          failed: 0,
          revenue: 0,
        });
      }
      for (const t of vtuTx) {
        const k = lagosDayKey(new Date(t.createdAt));
        const row = dailyMap.get(k);
        if (!row) continue;
        if (t.status === "DELIVERED") {
          const amt = Number(t.amount);
          const c = t.cost != null ? Number(t.cost) : amt;
          row.gmv = round2(row.gmv + amt);
          row.cost = round2(row.cost + c);
          row.orders += 1;
          row.revenue = round2(row.revenue + (amt - c));
        } else if (t.status === "FAILED" || t.status === "REFUNDED") {
          row.failed += 1;
        }
      }
      for (const c of commissionsInWindow) {
        const k = lagosDayKey(new Date(c.createdAt));
        const row = dailyMap.get(k);
        if (!row) continue;
        const amt = Number(c.amount);
        if (Number.isFinite(amt) && amt > 0) {
          row.revenue = round2(row.revenue - amt);
        }
      }
      const daily = Array.from(dailyMap.entries()).map(([date, v]) => ({
        date,
        label: date.slice(5),
        ...v,
      }));

      const successRate =
        deliveredVtu.length + failedVtu > 0
          ? (deliveredVtu.length / (deliveredVtu.length + failedVtu)) * 100
          : 100;

      const prevGmv = Number(prevAgg._sum.amount ?? 0);
      const prevCost = Number(prevAgg._sum.cost ?? prevGmv);
      const prevCommissions = Number(prevCommissionsAgg._sum.amount ?? 0);
      const prevProfit = round2(prevGmv - prevCost - prevCommissions);
      const gmvDeltaPct =
        prevGmv > 0 ? round2(((gmv - prevGmv) / prevGmv) * 100) : gmv > 0 ? 100 : 0;
      const profitDeltaPct =
        prevProfit > 0
          ? round2(((revenue - prevProfit) / prevProfit) * 100)
          : revenue > 0
            ? 100
            : 0;

      // Per-transaction profit ledger (up to 60 most recent delivered VTU orders in window)
      const profitTransactions = deliveredVtu.slice(0, 60).map((t) => {
        const customerPaid = round2(Number(t.amount));
        const costMissing = t.cost == null;
        const providerCost = round2(costMissing ? customerPaid : Number(t.cost));
        const profit = round2(customerPaid - providerCost);
        const txMarginPct =
          customerPaid > 0 ? round2((profit / customerPaid) * 100) : 0;
        return {
          orderRef: t.orderRef,
          service: t.service,
          networkCode: t.networkCode,
          planLabel: resolvePlanLabel(
            t.service,
            t.meta,
            t.networkCode,
            t.packageCode
          ),
          recipient:
            t.phone || t.meterNumber || t.smartCardNumber || null,
          wholesaler: resolveWholesaler(t.providerMeta, t.provider?.code),
          customerPaid,
          providerCost,
          profit,
          marginPct: txMarginPct,
          costMissing,
          createdAt: t.createdAt.toISOString(),
        };
      });

      return {
        windowDays: days,
        gmv,
        grossSpread,
        referralCommissions,
        todayCommissions,
        revenue,
        netProfit: revenue,
        cost,
        marginPct,
        avgOrder,
        avgProfitPerOrder,
        todaySales,
        todayCost,
        todayProfit,
        todayOrders,
        walletFunding,
        walletFundingCount,
        orders: deliveredVtu.length,
        failed: failedVtu,
        successRate,
        users,
        agents,
        newUsers,
        openDisputes,
        railSummary,
        gmvDeltaPct,
        profitDeltaPct,
        // False when the earlier period has nothing to divide by, so the UI doesn't present the 100 fallback as growth.
        hasPriorSales: prevGmv > 0,
        hasPriorProfit: prevProfit > 0,
        byService,
        byNetwork,
        byProvider,
        byStatus,
        daily,
        profitTransactions,
        networks: networks.map((n) => ({
          code: n.code,
          name: n.name,
          status: n.status,
          uptimePct: Number(n.uptimePct),
        })),
        providers: providers.map((p) => ({
          code: p.code,
          name: p.name,
          role: p.role,
          priority: p.priority,
          isActive: p.isActive,
          successRate: Number(p.successRate),
        })),
        recent: recent.map((t) => {
          const customerPaid = round2(Number(t.amount));
          const isVtu = VTU_SERVICES.has(t.service);
          const providerCost =
            isVtu && t.status === "DELIVERED"
              ? round2(t.cost != null ? Number(t.cost) : customerPaid)
              : null;
          return {
            orderRef: t.orderRef,
            service: t.service,
            status: t.status,
            amount: customerPaid,
            cost: providerCost,
            profit:
              providerCost != null ? round2(customerPaid - providerCost) : null,
            networkCode: t.networkCode,
            planLabel: resolvePlanLabel(
              t.service,
              t.meta,
              t.networkCode,
              t.packageCode
            ),
            wholesaler: isVtu
              ? resolveWholesaler(t.providerMeta, t.provider?.code)
              : null,
            phone: t.phone || t.meterNumber || t.smartCardNumber || null,
            createdAt: t.createdAt,
          };
        }),
        cachedAt: new Date().toISOString(),
      };
    },
    { ttl: CacheTTL.operational, tags: [CacheTags.analytics, CacheTags.admin] }
  );

  return privateJson(data);
}
