import "server-only";

import type { Redis } from "@upstash/redis";
import { verifyPin } from "@/lib/auth/pin";
import { createPinGuard, memoryStore, type PinScope, type PinStore } from "@/lib/auth/pin-policy";
import { getRedis } from "@/lib/redis";

/** Used for as long as Redis cannot be reached. */
const local = memoryStore();

async function shared<T>(ask: (redis: Redis) => Promise<T>, otherwise: () => Promise<T>): Promise<T> {
  const redis = getRedis();
  if (redis) {
    try {
      return await ask(redis);
    } catch (error) {
      console.error("[pin-lockout] Redis did not answer", error);
    }
  }
  return otherwise();
}

const store: PinStore = {
  read: (key) =>
    shared(
      async (redis) => {
        const [count, ttl] = await Promise.all([redis.get<number>(key), redis.ttl(key)]);
        return { count: Number(count ?? 0), endsInSec: ttl };
      },
      () => local.read(key)
    ),
  add: (key, livesSec) =>
    shared(
      async (redis) => {
        const [, count] = await redis
          .multi()
          .set(key, 0, { ex: livesSec, nx: true })
          .incr(key)
          .exec<[unknown, number]>();
        return count;
      },
      () => local.add(key, livesSec)
    ),
  set: (key, count, livesSec) =>
    shared(
      async (redis) => {
        await redis.set(key, count, { ex: livesSec });
      },
      () => local.set(key, count, livesSec)
    ),
  forget: async (keys) => {
    await local.forget(keys);
    await shared(
      async (redis) => {
        await redis.del(...keys);
      },
      async () => {}
    );
  },
};

const guard = createPinGuard(store);

/** Checks a PIN and counts the wrong ones. See pin-policy for the rules. */
export function checkPin(scope: PinScope, userId: string, pin: string, pinHash: string) {
  return guard.check(scope, userId, pin, () => verifyPin(pin, pinHash));
}

/** Seconds until this customer may use their PIN again, 0 when they may now. */
export const pinLockedFor = guard.lockedFor;

/** Opens the locks and forgets earlier ones: after a new PIN, or once the phone is proven. */
export const clearPinLocks = guard.clear;
