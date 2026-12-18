import { getRouterDiagnostics, type WholesalerStatus } from "@/lib/vtu/router-data";
import { getPremblyWalletStatus } from "@/lib/identity/prembly";

export type AdminRailRow = {
  id: string;
  label: string;
  role: "PRIMARY" | "AUTO" | "BACKUP";
  status: WholesalerStatus;
  enabled: boolean;
  balanceNgn: number | null;
  planCount: number;
  latencyMs: number | null;
  domains: string[];
  lastError: string | null;
};

export type AdminRailSummary = {
  totalFloatNgn: number;
  knownBalanceCount: number;
  healthyCount: number;
  enabledCount: number;
  totalPlansCached: number;
  rails: AdminRailRow[];
};

/**
 * Deduplicated, instant VTU rail snapshot (reads shared Upstash Redis snapshot;
 * never triggers blocking upstream calls on overview page loads).
 */
export async function getAdminRailTelemetry(): Promise<AdminRailSummary> {
  try {
    const [diag, prembly] = await Promise.all([
      getRouterDiagnostics({ autoProbeIfCold: false }),
      getPremblyWalletStatus({ forceRefresh: false }).catch(() => null),
    ]);
    const byId = new Map<string, AdminRailRow>();

    for (const d of diag.data) {
      if (!d.enabled) continue;
      byId.set(d.providerId, {
        id: d.providerId,
        label: d.label,
        role: d.providerId === "alrahuz" ? "PRIMARY" : "AUTO",
        status: d.status,
        enabled: d.enabled,
        balanceNgn: d.balanceNgn,
        planCount: d.planCount,
        latencyMs: d.latencyMs,
        domains: ["data"],
        lastError: d.lastError,
      });
    }

    for (const b of diag.bills) {
      if (!b.enabled) continue;
      const existing = byId.get(b.providerId);
      if (existing) {
        const mergedDomains = [...new Set([...existing.domains, ...b.domains])];
        existing.domains = mergedDomains;
        if (b.priority === 1) existing.role = "PRIMARY";
        if (existing.balanceNgn == null && b.balanceNgn != null) {
          existing.balanceNgn = b.balanceNgn;
        }
        if (existing.latencyMs == null && b.latencyMs != null) {
          existing.latencyMs = b.latencyMs;
        }
        if (existing.status === "IDLE" && b.status === "HEALTHY") {
          existing.status = "HEALTHY";
        }
      } else {
        byId.set(b.providerId, {
          id: b.providerId,
          label: b.label,
          role: b.priority === 1 ? "PRIMARY" : "BACKUP",
          status: b.status,
          enabled: b.enabled,
          balanceNgn: b.balanceNgn,
          planCount: 0,
          latencyMs: b.latencyMs,
          domains: b.domains,
          lastError: b.error,
        });
      }
    }

    if (prembly?.configured) {
      byId.set("prembly", {
        id: "prembly",
        label: prembly.mode === "SANDBOX" ? "Prembly (Sandbox)" : "Prembly Identity",
        role: "AUTO",
        status: prembly.status,
        enabled: true,
        balanceNgn: prembly.balanceNgn,
        planCount: 6,
        latencyMs: prembly.latencyMs,
        domains: ["nin", "bvn", "tin", "cac"],
        lastError: prembly.error,
      });
    }

    const orderWeight = (r: AdminRailRow) =>
      r.role === "PRIMARY" ? 0 : r.role === "AUTO" ? 1 : 2;
    const rails = [...byId.values()].sort(
      (a, b) =>
        orderWeight(a) - orderWeight(b) ||
        (b.balanceNgn ?? -1) - (a.balanceNgn ?? -1) ||
        b.planCount - a.planCount
    );

    let totalFloatNgn = 0;
    let knownBalanceCount = 0;
    let healthyCount = 0;
    for (const r of rails) {
      if (r.balanceNgn != null && Number.isFinite(r.balanceNgn)) {
        totalFloatNgn += r.balanceNgn;
        knownBalanceCount += 1;
      }
      if (r.status === "HEALTHY") healthyCount += 1;
    }

    return {
      totalFloatNgn: Math.round(totalFloatNgn * 100) / 100,
      knownBalanceCount,
      healthyCount,
      enabledCount: rails.length,
      totalPlansCached: diag.summary.totalPlansCached,
      rails,
    };
  } catch {
    return {
      totalFloatNgn: 0,
      knownBalanceCount: 0,
      healthyCount: 0,
      enabledCount: 0,
      totalPlansCached: 0,
      rails: [],
    };
  }
}
