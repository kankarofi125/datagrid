import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { parseStrictAmount } from "@/lib/money";
import { getClientIp } from "@/lib/rate-limit";

const MAX_PLAN_PRICE_NGN = 1_000_000;

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const data = await cached(
    CacheKeys.adminPlans(),
    async () => {
      const plans = await prisma.plan.findMany({
        include: { network: true },
        orderBy: [{ networkId: "asc" }, { sortOrder: "asc" }],
      });

      return {
        plans: plans.map((plan) => ({
          id: plan.id,
          name: plan.name,
          type: plan.type,
          networkCode: plan.network.code,
          sizeMb: plan.sizeMb,
          validityDays: plan.validityDays,
          retailPrice: Number(plan.retailPrice),
          resellerPrice: Number(plan.resellerPrice),
          isActive: plan.isActive,
          sortOrder: plan.sortOrder,
        })),
      };
    },
    { ttl: CacheTTL.catalog, tags: [CacheTags.admin, CacheTags.catalog] }
  );

  return privateJson(data);
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  const before = await prisma.plan.findUnique({ where: { id } });
  if (!before) return privateJson({ error: "Not found" }, { status: 404 });

  const data: {
    retailPrice?: number;
    resellerPrice?: number;
    isActive?: boolean;
    name?: string;
  } = {};

  if (body.retailPrice != null) {
    const p = parseStrictAmount(body.retailPrice, {
      min: 1,
      max: MAX_PLAN_PRICE_NGN,
    });
    if (p === null) {
      return privateJson({ error: "Invalid retailPrice" }, { status: 400 });
    }
    data.retailPrice = p;
  }

  if (body.resellerPrice != null) {
    const p = parseStrictAmount(body.resellerPrice, {
      min: 1,
      max: MAX_PLAN_PRICE_NGN,
    });
    if (p === null) {
      return privateJson({ error: "Invalid resellerPrice" }, { status: 400 });
    }
    data.resellerPrice = p;
  }

  const nextRetail = data.retailPrice ?? Number(before.retailPrice);
  const nextReseller = data.resellerPrice ?? Number(before.resellerPrice);
  if (nextReseller > nextRetail) {
    return privateJson(
      { error: "resellerPrice cannot exceed retailPrice" },
      { status: 400 }
    );
  }

  if (body.isActive != null) data.isActive = Boolean(body.isActive);
  if (body.name != null) {
    const name = String(body.name).trim();
    if (!name || name.length > 80) {
      return privateJson({ error: "Invalid plan name" }, { status: 400 });
    }
    data.name = name;
  }

  const after = await prisma.plan.update({ where: { id }, data });
  await writeAudit({
    actorId: session!.userId,
    action: "PLAN_UPDATE",
    entityType: "Plan",
    entityId: id,
    ip: getClientIp(req),
    before: {
      retailPrice: Number(before.retailPrice),
      resellerPrice: Number(before.resellerPrice),
      isActive: before.isActive,
      name: before.name,
    },
    after: {
      retailPrice: Number(after.retailPrice),
      resellerPrice: Number(after.resellerPrice),
      isActive: after.isActive,
      name: after.name,
    },
  });
  await invalidate([CacheTags.catalog, CacheTags.admin], true);

  return privateJson({ ok: true });
}
