import { getRedis } from "@/lib/redis";

export type CacheOpts = {
  /** TTL seconds */
  ttl?: number;
  /** How long an expired value may be used if the loader is temporarily unavailable (public/catalog keys only). */
  staleTtl?: number;
  tags?: string[];
  /** Override whether process-local memory cache is used alongside Redis. */
  allowLocal?: boolean;
};

const DEFAULT_TTL = 60;
const MAX_LOCAL_ENTRIES = 500;
const MAX_LOCAL_PUBLIC_TTL = 30;
const MAX_LOCAL_VOLATILE_DEV_TTL = 15;

const VOLATILE_PREFIXES = [
  "wallet:",
  "app-shell:",
  "dashboard:",
  "user-profile:",
  "user-analytics:",
  "notif:",
  "beneficiaries:",
  "referrals:",
  "schedules:",
  "agent-keys:",
  "history:",
  "admin:",
  "setting:",
];

function isVolatileKey(key: string): boolean {
  return VOLATILE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** Shared cache durations by volatility class. */
export const CacheTTL = {
  realtime: 10,
  operational: 20,
  user: 30,
  catalog: 120,
  settings: 300,
} as const;

type LocalEntry = {
  value: unknown;
  expiresAt: number;
  staleUntil: number;
  tags: string[];
};

const cacheScope = globalThis as typeof globalThis & {
  __datagridLocalCache?: Map<string, LocalEntry>;
  __datagridCacheLoads?: Map<string, Promise<unknown>>;
};
const localCache: Map<string, LocalEntry> =
  (cacheScope.__datagridLocalCache ??= new Map<string, LocalEntry>());
const activeLoads: Map<string, Promise<unknown>> =
  (cacheScope.__datagridCacheLoads ??= new Map<string, Promise<unknown>>());

function localSet<T>(
  key: string,
  value: T,
  ttl: number,
  staleTtl = 0,
  tags: string[] = []
) {
  const now = Date.now();
  localCache.delete(key);
  localCache.set(key, {
    value,
    expiresAt: now + ttl * 1000,
    staleUntil: now + (ttl + Math.max(staleTtl, 0)) * 1000,
    tags,
  });

  while (localCache.size > MAX_LOCAL_ENTRIES) {
    const oldest = localCache.keys().next().value;
    if (!oldest) break;
    localCache.delete(oldest);
  }
}

function localFresh<T>(key: string): T | null {
  const entry = localCache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.value as T;
}

/**
 * Cache-aside helper with request coalescing.
 * - Mutable per-user, financial, admin, and live setting keys bypass process-local
 *   memory cache whenever Redis is configured so cross-instance invalidations are
 *   immediate and never serve stale financial/auth data on loader errors.
 * - Public/catalog keys use a short bounded local cache plus stale-if-error fallback.
 */
export async function cached<T>(
  key: string,
  loader: () => Promise<T>,
  opts: CacheOpts = {}
): Promise<T> {
  const redis = getRedis();
  const ttl = opts.ttl ?? DEFAULT_TTL;
  const volatile = isVolatileKey(key);
  const useLocal =
    opts.allowLocal !== undefined
      ? opts.allowLocal
      : !volatile || !redis;
  const localTtl = volatile
    ? Math.min(ttl, MAX_LOCAL_VOLATILE_DEV_TTL)
    : redis
      ? Math.min(ttl, MAX_LOCAL_PUBLIC_TTL)
      : ttl;
  const staleTtl = volatile
    ? 0
    : (opts.staleTtl ?? Math.min(Math.max(ttl * 2, 60), 180));

  if (useLocal) {
    const localHit = localFresh<T>(key);
    if (localHit !== null) return localHit;
  }

  if (redis) {
    try {
      const hit = await redis.get<T>(key);
      if (hit !== null && hit !== undefined) {
        if (useLocal) {
          localSet(key, hit, localTtl, staleTtl, opts.tags);
        }
        return hit as T;
      }
    } catch (e) {
      console.warn("[cache] get failed", key, e);
    }
  }

  const existingLoad = activeLoads.get(key);
  if (existingLoad) return existingLoad as Promise<T>;

  const load = (async () => {
    try {
      const value = await loader();
      if (useLocal) {
        localSet(key, value, localTtl, staleTtl, opts.tags);
      }

      if (redis) {
        try {
          if (opts.tags?.length) {
            const pipe = redis.pipeline();
            pipe.set(key, value, { ex: ttl });
            const tagExpiry = Math.max(ttl * 4, 300);
            for (const tag of opts.tags) {
              pipe.sadd(`tag:${tag}`, key);
              pipe.expire(`tag:${tag}`, tagExpiry);
            }
            await pipe.exec();
          } else {
            await redis.set(key, value, { ex: ttl });
          }
        } catch (e) {
          console.warn("[cache] set failed", key, e);
        }
      }

      return value;
    } catch (error) {
      if (!volatile) {
        const stale = localCache.get(key);
        if (stale && stale.staleUntil > Date.now()) {
          console.warn("[cache] serving stale value after loader failure", key);
          return stale.value as T;
        }
      }
      throw error;
    } finally {
      activeLoads.delete(key);
    }
  })();

  activeLoads.set(key, load);
  return load;
}

export async function cacheGet<T>(
  key: string,
  localTtlSec = 10
): Promise<T | null> {
  const redis = getRedis();
  const useLocal = !isVolatileKey(key) || !redis;
  if (useLocal) {
    const localHit = localFresh<T>(key);
    if (localHit !== null) return localHit;
  }
  if (!redis) return null;
  try {
    const hit = (await redis.get<T>(key)) ?? null;
    if (hit !== null && useLocal) {
      localSet(key, hit, Math.min(Math.max(localTtlSec, 1), MAX_LOCAL_PUBLIC_TTL));
    }
    return hit;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(key: string, value: T, ttl = DEFAULT_TTL) {
  const redis = getRedis();
  if (!isVolatileKey(key) || !redis) {
    localSet(
      key,
      value,
      redis ? Math.min(ttl, MAX_LOCAL_PUBLIC_TTL) : ttl
    );
  }
  if (!redis) return;
  try {
    await redis.set(key, value, { ex: ttl });
  } catch (e) {
    console.warn("[cache] set failed", key, e);
  }
}

/** Delete one key or every key under a tag */
export async function invalidate(keysOrTag: string | string[], asTag = false) {
  const targets = Array.isArray(keysOrTag) ? keysOrTag : [keysOrTag];
  if (asTag) {
    for (const [key, entry] of localCache) {
      if (entry.tags.some((tag) => targets.includes(tag))) localCache.delete(key);
    }
  } else {
    for (const key of targets) localCache.delete(key);
  }

  const redis = getRedis();
  if (!redis) return;
  try {
    if (asTag) {
      for (const tag of targets) {
        const members = await redis.smembers(`tag:${tag}`);
        if (members?.length) {
          await redis.del(...members, `tag:${tag}`);
        } else {
          await redis.del(`tag:${tag}`);
        }
      }
      return;
    }
    if (targets.length) await redis.del(...targets);
  } catch (e) {
    console.warn("[cache] invalidate failed", keysOrTag, e);
  }
}

export const CacheKeys = {
  analytics: (days: number) => `analytics:v1:${days}`,
  catalogPlans: (network?: string | null) =>
    `catalog:plans:v1:${network || "all"}`,
  catalogNetworks: () => "catalog:networks:v1",
  catalogBillers: () => "catalog:billers:v1",
  adminServices: () => "admin:services:v1",
  adminGateways: () => "admin:gateways:v1",
  adminIntegrations: () => "admin:integrations:v1",
  adminProviders: () => "admin:providers:v1",
  adminPlans: () => "admin:plans:v1",
  adminSettings: () => "admin:settings:v1",
  adminAudit: () => "admin:audit:v1",
  adminDisputes: () => "admin:disputes:v1",
  adminWalletRequests: () => "admin:wallet-requests:v1",
  adminUsers: (query?: string | null) =>
    `admin:users:v1:${encodeURIComponent(query?.trim().toLowerCase() || "recent")}`,
  adminTransactions: (query: string) =>
    `admin:transactions:v1:${encodeURIComponent(query)}`,
  wallet: (userId: string) => `wallet:v1:${userId}`,
  appShell: (userId: string) => `app-shell:v1:${userId}`,
  dashboard: (userId: string) => `dashboard:v1:${userId}`,
  userAnalytics: (userId: string) => `user-analytics:v1:${userId}`,
  userProfile: (userId: string) => `user-profile:v1:${userId}`,
  notifications: (userId: string) => `notif:v1:${userId}`,
  beneficiaries: (userId: string, service?: string | null) =>
    `beneficiaries:v1:${userId}:${service?.toUpperCase() || "all"}`,
  referrals: (userId: string) => `referrals:v1:${userId}`,
  schedules: (userId: string) => `schedules:v1:${userId}`,
  agentKeys: (userId: string) => `agent-keys:v1:${userId}`,
  history: (userId: string) => `history:v1:${userId}`,
  settingNumber: (key: string) => `setting:number:v1:${key}`,
  settingJson: (key: string) => `setting:json:v1:${key}`,
  landing: () => "landing:v1",
  health: () => "health:v1",
};

export const CacheTags = {
  analytics: "analytics",
  catalog: "catalog",
  admin: "admin",
  settings: "settings",
  wallet: (userId: string) => `wallet:${userId}`,
  notifications: (userId: string) => `notif:${userId}`,
  beneficiaries: (userId: string) => `beneficiaries:${userId}`,
  schedules: (userId: string) => `schedules:${userId}`,
  agentKeys: (userId: string) => `agent-keys:${userId}`,
};
