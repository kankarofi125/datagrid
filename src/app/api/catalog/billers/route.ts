import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { BillerCategory } from "@prisma/client";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { publicCatalogJson } from "@/lib/http-cache";

const VALID_CATEGORIES = new Set<BillerCategory>([
  "ELECTRICITY",
  "CABLE",
  "EXAM",
]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("category")?.trim().toUpperCase() || null;

  if (raw === "BETTING") {
    return NextResponse.json(
      { billers: [], cachedAt: new Date().toISOString() },
      { status: 410 }
    );
  }

  if (raw && !VALID_CATEGORIES.has(raw as BillerCategory)) {
    return NextResponse.json({ error: "Unknown biller category" }, { status: 400 });
  }

  const category = (raw as BillerCategory | null) || undefined;
  const cacheKey = `${CacheKeys.catalogBillers()}:${category || "all"}`;

  const data = await cached(
    cacheKey,
    async () => {
      const billers = await prisma.biller.findMany({
        where: {
          isActive: true,
          category: category || { not: "BETTING" },
        },
        include: {
          packages: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          },
        },
        orderBy: { name: "asc" },
      });

      return {
        billers: billers.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          category: b.category,
          validateType: b.validateType,
          packages: b.packages.map((p) => ({
            id: p.id,
            code: p.code,
            name: p.name,
            amount: Number(p.amount),
            // resellerPrice omitted from public catalog (margin protection)
            validityDays: p.validityDays,
          })),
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
