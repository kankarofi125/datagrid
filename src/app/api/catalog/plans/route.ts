import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { publicCatalogJson } from "@/lib/http-cache";
import { readPricingRules } from "@/lib/pricing/quote";

const VALID_NETWORKS = new Set(["MTN", "GLO", "AIRTEL", "NINEMOBILE"]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("network")?.trim().toUpperCase() || null;
  const normalized = raw === "9MOBILE" ? "NINEMOBILE" : raw;

  if (normalized && !VALID_NETWORKS.has(normalized)) {
    return NextResponse.json({ error: "Unknown network" }, { status: 400 });
  }

  const data = await cached(
    CacheKeys.catalogPlans(normalized),
    async () => {
      const { services } = await readPricingRules();
      const plans = services.DATA
        ? await prisma.plan.findMany({
            where: {
              isActive: true,
              network: { isActive: true, ...(normalized ? { code: normalized } : {}) },
            },
            include: { network: true },
            orderBy: [{ sortOrder: "asc" }, { retailPrice: "asc" }],
          })
        : [];

      return {
        plans: plans.map((p) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          sizeMb: p.sizeMb,
          validityDays: p.validityDays,
          retailPrice: Number(p.retailPrice),
          // resellerPrice omitted from public catalog (margin protection)
          networkCode: p.network.code,
          networkName: p.network.name,
          networkColor: p.network.color,
        })),
        cachedAt: new Date().toISOString(),
      };
    },
    { ttl: CacheTTL.catalog, tags: [CacheTags.catalog] }
  );

  return publicCatalogJson(data, {
    headers: { "X-Cache-Layer": "server" },
  });
}
