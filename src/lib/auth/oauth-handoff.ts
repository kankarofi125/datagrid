import "server-only";

import { randomBytes } from "crypto";
import { getRedis } from "@/lib/redis";

export type OAuthHandoffPayload = {
  userId: string;
  phone: string;
  role: string;
  needsPinSetup: boolean;
};

const HANDOFF_TTL_SEC = 60;
const localStore = new Map<string, { payload: OAuthHandoffPayload; exp: number }>();

function pruneLocal(now: number) {
  if (localStore.size < 1000) return;
  for (const [k, v] of localStore) {
    if (v.exp <= now) localStore.delete(k);
  }
}

/**
 * Create a short-lived, strictly single-use opaque OAuth handoff token.
 * Never embeds sealed session data in URL query strings.
 */
export async function createOAuthHandoff(
  payload: OAuthHandoffPayload
): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  const key = `oauth-handoff:${token}`;
  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(key, payload, { ex: HANDOFF_TTL_SEC });
      return token;
    } catch {
      // fall through to local
    }
  }
  const now = Date.now();
  pruneLocal(now);
  localStore.set(key, { payload, exp: now + HANDOFF_TTL_SEC * 1000 });
  return token;
}

/**
 * Atomically consume a single-use OAuth handoff token (`GETDEL` on Redis).
 */
export async function consumeOAuthHandoff(
  token: string | null | undefined
): Promise<OAuthHandoffPayload | null> {
  const clean = (token || "").trim();
  if (!clean || clean.length > 128) return null;
  const key = `oauth-handoff:${clean}`;

  const redis = getRedis();
  if (redis) {
    try {
      const hit = await redis.getdel<OAuthHandoffPayload>(key);
      if (hit && hit.userId && hit.phone && hit.role) return hit;
      return null;
    } catch {
      // fall through to local
    }
  }

  const entry = localStore.get(key);
  if (!entry) return null;
  localStore.delete(key);
  if (entry.exp <= Date.now()) return null;
  return entry.payload;
}
