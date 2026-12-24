import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";

const defaults = {
  "referral.signup_bonus_ngn": 0,
  "referral.purchase_pct_bps": 50, // 0.5%
  "referral.window_months": 12,
  "agent.volume_threshold_ngn": 500_000,
} as const;

export const SETTING_BOUNDS: Record<
  keyof typeof defaults,
  { min: number; max: number }
> = {
  "referral.signup_bonus_ngn": { min: 0, max: 10_000 },
  "referral.purchase_pct_bps": { min: 0, max: 1_000 }, // max 10%
  "referral.window_months": { min: 1, max: 60 },
  "agent.volume_threshold_ngn": { min: 1_000, max: 100_000_000 },
};

export type NumericSettingKey = keyof typeof defaults;

function clampSetting(key: NumericSettingKey, n: number): number {
  const b = SETTING_BOUNDS[key];
  if (!Number.isFinite(n)) return defaults[key];
  return Math.min(b.max, Math.max(b.min, n));
}

export async function getSettingNumber(key: NumericSettingKey): Promise<number> {
  return cached(
    CacheKeys.settingNumber(key),
    async () => {
      const row = await prisma.setting.findUnique({ where: { key } });
      if (!row) return defaults[key];
      try {
        const value = JSON.parse(row.value);
        const parsed = typeof value === "number" ? value : Number(value);
        return Number.isFinite(parsed) ? clampSetting(key, parsed) : defaults[key];
      } catch {
        const parsed = Number(row.value);
        return Number.isFinite(parsed) ? clampSetting(key, parsed) : defaults[key];
      }
    },
    { ttl: CacheTTL.settings, tags: [CacheTags.settings] }
  );
}

/** Straight from the database: what an order costs must never be a remembered value. */
export async function readSettingJson<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function getSettingJson<T>(key: string, fallback: T): Promise<T> {
  return cached(CacheKeys.settingJson(key), () => readSettingJson(key, fallback), {
    ttl: CacheTTL.settings,
    tags: [CacheTags.settings],
  });
}

export async function isGatewayEnabled(
  gateway: "payrant" | "paystack" | "flutterwave" | "monnify",
  fallback = true
): Promise<boolean> {
  const cfg = await getSettingJson<{ enabled?: boolean }>(
    `gateway.${gateway}`,
    { enabled: fallback }
  );
  return cfg?.enabled !== false;
}
