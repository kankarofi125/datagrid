import { adminGate } from "@/lib/admin";
import { writeAudit } from "@/lib/audit";
import { CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import {
  getIdentityCatalog,
  IDENTITY_SETTING_KEY,
  isIdentityServiceCode,
  type IdentityCatalogOverride,
} from "@/lib/identity/catalog";
import { getPremblyMode, isPremblyConfigured } from "@/lib/identity/prembly";
import { parseStrictAmount } from "@/lib/money";
import { getClientIp } from "@/lib/rate-limit";

const MAX_IDENTITY_PRICE_NGN = 100_000;

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const services = await getIdentityCatalog();
  return privateJson({
    configured: isPremblyConfigured(),
    mode: getPremblyMode(),
    services: services.map((s) => ({
      code: s.code,
      name: s.name,
      shortName: s.shortName,
      category: s.category,
      retailPrice: s.retailPrice,
      resellerPrice: s.resellerPrice,
      isActive: s.isActive,
    })),
  });
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "").trim().toUpperCase();
  if (!isIdentityServiceCode(code)) {
    return privateJson({ error: "Invalid identity service code" }, { status: 400 });
  }

  const catalog = await getIdentityCatalog();
  const current = catalog.find((item) => item.code === code);
  if (!current) {
    return privateJson({ error: "Identity service not found" }, { status: 404 });
  }

  let nextRetail = current.retailPrice;
  let nextReseller = current.resellerPrice;
  let nextActive = current.isActive;

  if (body.retailPrice != null) {
    const p = parseStrictAmount(body.retailPrice, {
      min: 50,
      max: MAX_IDENTITY_PRICE_NGN,
    });
    if (p === null) {
      return privateJson(
        { error: "Retail price must be between ₦50 and ₦100,000" },
        { status: 400 }
      );
    }
    nextRetail = p;
  }

  if (body.resellerPrice != null) {
    const p = parseStrictAmount(body.resellerPrice, {
      min: 50,
      max: MAX_IDENTITY_PRICE_NGN,
    });
    if (p === null) {
      return privateJson(
        { error: "Reseller price must be between ₦50 and ₦100,000" },
        { status: 400 }
      );
    }
    nextReseller = p;
  }

  if (nextReseller > nextRetail) {
    return privateJson(
      { error: "Reseller price cannot exceed retail price" },
      { status: 400 }
    );
  }

  if (body.isActive != null) {
    nextActive = Boolean(body.isActive);
  }

  const existingRow = await prisma.setting.findUnique({
    where: { key: IDENTITY_SETTING_KEY },
  });
  let overrides: IdentityCatalogOverride = {};
  if (existingRow) {
    try {
      const parsed = JSON.parse(existingRow.value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        overrides = parsed as IdentityCatalogOverride;
      }
    } catch {
      overrides = {};
    }
  }

  overrides[code] = {
    retailPrice: nextRetail,
    resellerPrice: nextReseller,
    isActive: nextActive,
  };

  await prisma.setting.upsert({
    where: { key: IDENTITY_SETTING_KEY },
    update: { value: JSON.stringify(overrides) },
    create: { key: IDENTITY_SETTING_KEY, value: JSON.stringify(overrides) },
  });

  await writeAudit({
    actorId: session!.userId,
    action: "IDENTITY_RATE_UPDATE",
    entityType: "Setting",
    entityId: `${IDENTITY_SETTING_KEY}:${code}`,
    ip: getClientIp(req),
    before: {
      retailPrice: current.retailPrice,
      resellerPrice: current.resellerPrice,
      isActive: current.isActive,
    },
    after: {
      retailPrice: nextRetail,
      resellerPrice: nextReseller,
      isActive: nextActive,
    },
  });

  await invalidate([CacheTags.settings, CacheTags.catalog, CacheTags.admin], true);

  return privateJson({
    ok: true,
    service: {
      code,
      retailPrice: nextRetail,
      resellerPrice: nextReseller,
      isActive: nextActive,
    },
  });
}
