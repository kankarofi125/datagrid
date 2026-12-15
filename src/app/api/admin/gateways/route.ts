import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { isPaymentSimulateMode } from "@/lib/payments/simulator";
import { getClientIp } from "@/lib/rate-limit";

const GATEWAY_KEYS = [
  "gateway.payrant",
  "gateway.monnify",
  "gateway.paystack",
  "gateway.flutterwave",
] as const;

const DEFAULTS: Record<string, object> = {
  "gateway.payrant": {
    name: "Payrant",
    enabled: true,
    mode: "live",
  },
  "gateway.monnify": {
    name: "Monnify",
    enabled: false,
    mode: "live",
  },
  "gateway.paystack": {
    name: "Paystack",
    enabled: false,
    mode: "live",
  },
  "gateway.flutterwave": {
    name: "Flutterwave",
    enabled: false,
    mode: "live",
  },
};

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const runtimeMode = isPaymentSimulateMode() ? "simulate" : "live";

  const data = await cached(
    CacheKeys.adminGateways(),
    async () => {
      const rows = await prisma.setting.findMany({
        where: { key: { in: [...GATEWAY_KEYS] } },
      });
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));

      const envHints = {
        payrant: Boolean(
          process.env.PAYRANT_API_KEY?.trim() ||
            process.env.PAYRANT_SECRET_KEY?.trim()
        ),
        paystack: Boolean(process.env.PAYSTACK_SECRET_KEY?.trim()),
        flutterwave: Boolean(process.env.FLUTTERWAVE_SECRET_KEY?.trim()),
        monnify: Boolean(process.env.MONNIFY_API_KEY?.trim()),
      };

      const gateways = GATEWAY_KEYS.map((key) => {
        let cfg = { ...DEFAULTS[key] } as Record<string, unknown>;
        try {
          if (map[key]) cfg = { ...cfg, ...JSON.parse(map[key]) };
        } catch {
          /* keep default */
        }
        const code = key.split(".")[1];
        return {
          key,
          code,
          ...cfg,
          envConfigured: envHints[code as keyof typeof envHints] || false,
          paymentMode: runtimeMode,
        };
      });

      return {
        gateways,
        paymentMode: runtimeMode,
        cachedAt: new Date().toISOString(),
      };
    },
    { ttl: CacheTTL.settings, tags: [CacheTags.admin, CacheTags.settings] }
  );

  return privateJson(data);
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  if (session!.role !== "SUPER_ADMIN") {
    return privateJson(
      { error: "Only SUPER_ADMIN can update payment gateways" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const key = String(body.key || "");
  if (!GATEWAY_KEYS.includes(key as (typeof GATEWAY_KEYS)[number])) {
    return privateJson({ error: "Unknown gateway" }, { status: 400 });
  }

  if (body.mode !== undefined && body.mode !== "simulate" && body.mode !== "live") {
    return privateJson(
      { error: "mode must be 'simulate' or 'live'" },
      { status: 400 }
    );
  }

  const existing = await prisma.setting.findUnique({ where: { key } });
  let prev: Record<string, unknown> = { ...DEFAULTS[key] };
  try {
    if (existing) prev = { ...prev, ...JSON.parse(existing.value) };
  } catch {
    /* */
  }

  const next = {
    ...prev,
    enabled: body.enabled != null ? Boolean(body.enabled) : prev.enabled,
    mode: body.mode ?? prev.mode,
  };

  await prisma.setting.upsert({
    where: { key },
    update: { value: JSON.stringify(next) },
    create: { key, value: JSON.stringify(next) },
  });

  await prisma.auditLog.create({
    data: {
      actorId: session!.userId,
      action: "GATEWAY_UPDATE",
      entityType: "Setting",
      entityId: key,
      ip: getClientIp(req),
      before: JSON.stringify(prev),
      after: JSON.stringify(next),
    },
  });

  await invalidate([CacheTags.admin, CacheTags.settings], true);

  return privateJson({ ok: true, gateway: { key, ...next } });
}
