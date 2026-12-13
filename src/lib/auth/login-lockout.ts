import "server-only";

import { getRedis } from "@/lib/redis";

/**
 * Atomic login/PIN attempt lockout backed by Redis `INCR`/`EXPIRE`
 * (with bounded process-local fallback when Redis is unavailable).
 * Keys are namespaced so customer PIN, transaction PIN, and admin password
 * do not share counters.
 */

const MAX_ATTEMPTS = 5;
const WINDOW_SEC = 15 * 60;
const LOCK_SEC = 15 * 60;
const MAX_LOCAL_ENTRIES = 5000;

type LocalFailState = {
  count: number;
  lockedUntil: number;
  expiresAt: number;
};

const localFails = new Map<string, LocalFailState>();

function countKey(namespace: string, id: string) {
  return `login-fail-cnt:${namespace}:${id}`;
}

function lockKey(namespace: string, id: string) {
  return `login-fail-lock:${namespace}:${id}`;
}

function pruneLocal(now: number) {
  if (localFails.size < MAX_LOCAL_ENTRIES) return;
  for (const [k, v] of localFails) {
    if (v.expiresAt <= now && v.lockedUntil <= now) localFails.delete(k);
  }
  if (localFails.size >= MAX_LOCAL_ENTRIES) {
    const oldest = localFails.keys().next().value;
    if (oldest) localFails.delete(oldest);
  }
}

export async function getLoginLockStatus(
  namespace: string,
  id: string
): Promise<{ locked: false } | { locked: true; retryAfterSec: number }> {
  const redis = getRedis();
  if (redis) {
    try {
      const ttl = await redis.ttl(lockKey(namespace, id));
      if (typeof ttl === "number" && ttl > 0) {
        return { locked: true, retryAfterSec: ttl };
      }
      return { locked: false };
    } catch {
      /* fall through to local */
    }
  }

  const now = Date.now();
  const state = localFails.get(countKey(namespace, id));
  if (state && state.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
    };
  }
  return { locked: false };
}

export async function recordLoginFailure(
  namespace: string,
  id: string
): Promise<{
  locked: boolean;
  attemptsLeft: number;
  retryAfterSec?: number;
}> {
  const redis = getRedis();
  if (redis) {
    try {
      const lKey = lockKey(namespace, id);
      const existingTtl = await redis.ttl(lKey);
      if (typeof existingTtl === "number" && existingTtl > 0) {
        return { locked: true, attemptsLeft: 0, retryAfterSec: existingTtl };
      }

      const cKey = countKey(namespace, id);
      const count = await redis.incr(cKey);
      if (count === 1) {
        await redis.expire(cKey, WINDOW_SEC);
      }

      if (count >= MAX_ATTEMPTS) {
        await redis.set(lKey, "1", { ex: LOCK_SEC });
        await redis.del(cKey);
        return {
          locked: true,
          attemptsLeft: 0,
          retryAfterSec: LOCK_SEC,
        };
      }
      return {
        locked: false,
        attemptsLeft: Math.max(0, MAX_ATTEMPTS - count),
      };
    } catch {
      /* fall through to local */
    }
  }

  const now = Date.now();
  pruneLocal(now);
  const key = countKey(namespace, id);
  let state = localFails.get(key);
  if (state && state.lockedUntil > now) {
    return {
      locked: true,
      attemptsLeft: 0,
      retryAfterSec: Math.ceil((state.lockedUntil - now) / 1000),
    };
  }
  if (!state || state.expiresAt <= now || (state.lockedUntil && state.lockedUntil <= now)) {
    state = { count: 0, lockedUntil: 0, expiresAt: now + WINDOW_SEC * 1000 };
  }
  state.count += 1;
  if (state.count >= MAX_ATTEMPTS) {
    state.lockedUntil = now + LOCK_SEC * 1000;
    state.expiresAt = state.lockedUntil;
    state.count = MAX_ATTEMPTS;
    localFails.set(key, state);
    return {
      locked: true,
      attemptsLeft: 0,
      retryAfterSec: LOCK_SEC,
    };
  }
  localFails.set(key, state);
  return {
    locked: false,
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - state.count),
  };
}

export async function clearLoginFailures(namespace: string, id: string) {
  localFails.delete(countKey(namespace, id));
  const redis = getRedis();
  if (redis) {
    try {
      await Promise.all([
        redis.del(countKey(namespace, id)),
        redis.del(lockKey(namespace, id)),
      ]);
    } catch {
      /* ignore */
    }
  }
}

/** PIN login convenience wrappers (same counters as before). */
export async function getPinLockStatus(phoneE164: string) {
  return getLoginLockStatus("pin", phoneE164);
}
export async function recordPinFailure(phoneE164: string) {
  return recordLoginFailure("pin", phoneE164);
}
export async function clearPinFailures(phoneE164: string) {
  return clearLoginFailures("pin", phoneE164);
}
