import "server-only";

import { getRedis } from "@/lib/redis";

type LocalBucket = { count: number; resetAt: number };
const MAX_LOCAL_KEYS = 5000;
const localBuckets = new Map<string, LocalBucket>();

function pruneLocalBuckets(now: number) {
  if (localBuckets.size < MAX_LOCAL_KEYS) return;
  for (const [k, v] of localBuckets) {
    if (v.resetAt <= now) localBuckets.delete(k);
  }
  if (localBuckets.size >= MAX_LOCAL_KEYS) {
    const oldest = localBuckets.keys().next().value;
    if (oldest) localBuckets.delete(oldest);
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "unknown";
}

/**
 * Atomic fixed-window rate limiter backed by Upstash Redis (`INCR` + `EXPIRE`),
 * with a bounded in-memory fallback when Redis is unavailable.
 */
export async function checkRateLimit(
  key: string,
  opts: { limit: number; windowSec: number }
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  const redisKey = `rl:${key}`;
  const redis = getRedis();
  if (redis) {
    try {
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.expire(redisKey, opts.windowSec);
      }
      if (count > opts.limit) {
        const ttl = await redis.ttl(redisKey).catch(() => opts.windowSec);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: ttl > 0 ? ttl : opts.windowSec,
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, opts.limit - count),
        retryAfterSec: 0,
      };
    } catch {
      // Fall through to local fallback
    }
  }

  const now = Date.now();
  pruneLocalBuckets(now);
  const existing = localBuckets.get(redisKey);
  if (!existing || existing.resetAt <= now) {
    localBuckets.set(redisKey, {
      count: 1,
      resetAt: now + opts.windowSec * 1000,
    });
    return {
      allowed: true,
      remaining: Math.max(0, opts.limit - 1),
      retryAfterSec: 0,
    };
  }
  existing.count += 1;
  if (existing.count > opts.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return {
    allowed: true,
    remaining: Math.max(0, opts.limit - existing.count),
    retryAfterSec: 0,
  };
}
