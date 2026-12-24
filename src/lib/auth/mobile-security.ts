import "server-only";

import { createHash } from "crypto";
import type { SessionData } from "@/lib/auth/session";
import { getRedis } from "@/lib/redis";

type Pending = SessionData["pendingSecurity"];

/**
 * A change of PIN or email takes two requests with a code in between. The website keeps the
 * step in its cookie. The phone app signs in with a token and has none, so its step is kept here.
 */
const local = new Map<string, NonNullable<Pending>>();
const keyOf = (token: string) =>
  `mobile-security:${createHash("sha256").update(token).digest("hex")}`;

export async function readMobileSecurity(token: string): Promise<Pending> {
  const key = keyOf(token);
  const redis = getRedis();
  const kept = redis ? await redis.get<NonNullable<Pending>>(key) : local.get(key);
  return kept && kept.expiresAt > Date.now() ? kept : undefined;
}

export async function saveMobileSecurity(token: string, pending: Pending): Promise<void> {
  const key = keyOf(token);
  const redis = getRedis();
  const left = pending ? Math.ceil((pending.expiresAt - Date.now()) / 1000) : 0;
  if (!pending || left <= 0) {
    if (redis) await redis.del(key);
    else local.delete(key);
  } else if (redis) {
    await redis.set(key, pending, { ex: left });
  } else {
    local.set(key, pending);
  }
}
