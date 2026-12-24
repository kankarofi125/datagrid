import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { SETTING_BOUNDS, type NumericSettingKey } from "@/lib/settings";
import { isReferralSignupBonusEnabled } from "@/lib/features";
import { getClientIp } from "@/lib/rate-limit";
import { companyNumber, whatsAppNumber } from "@/lib/support";

const NUMERIC_KEYS = new Set<string>(Object.keys(SETTING_BOUNDS));
const STRING_KEYS = new Set<string>(["support.whatsapp", "brand.cac_rc"]);
const ALL_KEYS = [...NUMERIC_KEYS, ...STRING_KEYS];

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const data = await cached(
    CacheKeys.adminSettings(),
    async () => {
      const rows = await prisma.setting.findMany({
        where: { key: { in: ALL_KEYS } },
      });
      const settings: Record<string, unknown> = {};
      for (const row of rows) {
        try {
          settings[row.key] = JSON.parse(row.value);
        } catch {
          settings[row.key] = row.value;
        }
      }
      // The examples new installations start with are not shown to customers, so not here either.
      if (!whatsAppNumber(settings["support.whatsapp"])) settings["support.whatsapp"] = "";
      if (!companyNumber(settings["brand.cac_rc"])) settings["brand.cac_rc"] = "";
      return { settings };
    },
    { ttl: CacheTTL.settings, tags: [CacheTags.admin, CacheTags.settings] }
  );

  const signupBonusEnabled = isReferralSignupBonusEnabled();
  return privateJson({
    settings: signupBonusEnabled
      ? data.settings
      : { ...data.settings, "referral.signup_bonus_ngn": 0 },
    flags: {
      referralSignupBonusEnabled: signupBonusEnabled,
    },
  });
}

export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const updates = body.settings as Record<string, unknown> | undefined;
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return privateJson({ error: "settings object required" }, { status: 400 });
  }

  const sanitized: Record<string, number | string> = {};
  for (const [key, rawValue] of Object.entries(updates)) {
    if (NUMERIC_KEYS.has(key)) {
      if (session!.role !== "SUPER_ADMIN") {
        return privateJson(
          { error: "Only SUPER_ADMIN can update financial settings" },
          { status: 403 }
        );
      }
      const n = typeof rawValue === "number" ? rawValue : Number(rawValue);
      const bounds = SETTING_BOUNDS[key as NumericSettingKey];
      if (!Number.isFinite(n) || n < bounds.min || n > bounds.max) {
        return privateJson(
          {
            error: `${key} must be between ${bounds.min} and ${bounds.max}`,
          },
          { status: 400 }
        );
      }
      sanitized[key] = Math.round(n * 100) / 100;
    } else if (STRING_KEYS.has(key)) {
      const s = String(rawValue ?? "").trim();
      if (s.length > 100) {
        return privateJson({ error: `${key} is too long` }, { status: 400 });
      }
      if (s && key === "support.whatsapp" && !whatsAppNumber(s)) {
        return privateJson(
          { error: "Enter the full WhatsApp number, for example 0803 123 4567." },
          { status: 400 }
        );
      }
      sanitized[key] = s;
    }
  }

  const keysToWrite = Object.keys(sanitized);
  if (keysToWrite.length === 0) {
    return privateJson({ error: "No valid settings provided" }, { status: 400 });
  }

  const prevRows = await prisma.setting.findMany({
    where: { key: { in: keysToWrite } },
  });
  const before = Object.fromEntries(prevRows.map((r) => [r.key, r.value]));

  for (const [key, value] of Object.entries(sanitized)) {
    await prisma.setting.upsert({
      where: { key },
      update: { value: JSON.stringify(value) },
      create: { key, value: JSON.stringify(value) },
    });
  }

  await writeAudit({
    actorId: session!.userId,
    action: "SETTINGS_UPDATE",
    entityType: "Setting",
    ip: getClientIp(req),
    before,
    after: sanitized,
  });
  await invalidate([CacheTags.settings, CacheTags.admin], true);

  return privateJson({ ok: true, settings: sanitized });
}
