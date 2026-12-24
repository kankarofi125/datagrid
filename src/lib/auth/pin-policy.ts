import { LOCK_SECONDS, pinLockedText, pinWrongText } from "@/lib/pin-feedback";

/** The third wrong PIN locks. */
const TRIES = 3;
/** Wrong PINs add up for this long, so two tries every few minutes do not go unnoticed. */
const TRIES_LIVE_SEC = 24 * 60 * 60;
const LOCKS_LIVE_SEC = 7 * 24 * 60 * 60;

/** Where a PIN is typed: at sign-in, or in the app to approve something. */
export type PinScope = "login" | "pay";

export type PinCheck =
  | { ok: true }
  | {
      ok: false;
      code: "PIN_REQUIRED" | "PIN_INVALID" | "PIN_LOCKED";
      status: 400 | 401 | 429;
      error: string;
      attemptsLeft?: number;
      retryAfterSec?: number;
    };

/** Counters that disappear by themselves. */
export type PinStore = {
  read(key: string): Promise<{ count: number; endsInSec: number }>;
  /** Adds one and returns the new count. `livesSec` only applies to a new counter. */
  add(key: string, livesSec: number): Promise<number>;
  set(key: string, count: number, livesSec: number): Promise<void>;
  forget(keys: string[]): Promise<void>;
};

const triesKey = (scope: PinScope, userId: string) => `pin-tries:${scope}:${userId}`;
const locksKey = (scope: PinScope, userId: string) => `pin-locks:${scope}:${userId}`;

/**
 * Checks PINs and locks after too many wrong ones.
 *
 * Wrong PINs in the app lock signing in as well: someone holding the phone is guessing.
 * Not the other way round: the sign-in page only needs a phone number, so anyone could
 * otherwise stop a customer's payments.
 */
export function createPinGuard(store: PinStore) {
  /** Seconds until the lock ends, 0 when there is none. */
  async function lockedFor(scope: PinScope, userId: string): Promise<number> {
    const { count, endsInSec } = await store.read(triesKey(scope, userId));
    return count >= TRIES ? Math.max(1, endsInSec) : 0;
  }

  const locked = (seconds: number): PinCheck => ({
    ok: false,
    code: "PIN_LOCKED",
    status: 429,
    attemptsLeft: 0,
    retryAfterSec: seconds,
    error: pinLockedText(seconds),
  });

  async function lock(scope: PinScope, userId: string): Promise<number> {
    const nth = await store.add(locksKey(scope, userId), LOCKS_LIVE_SEC);
    const seconds = LOCK_SECONDS[Math.min(nth, LOCK_SECONDS.length) - 1];
    // The count stays: guesses still under way must find the lock, not start a new count.
    await store.set(triesKey(scope, userId), TRIES, seconds);
    if (scope === "pay" && (await lockedFor("login", userId)) < seconds) {
      await store.set(triesKey("login", userId), TRIES, seconds);
    }
    return seconds;
  }

  async function check(
    scope: PinScope,
    userId: string,
    pin: string,
    isRight: () => Promise<boolean>
  ): Promise<PinCheck> {
    if (!/^\d{4}$/.test(pin)) {
      return { ok: false, code: "PIN_REQUIRED", status: 400, error: "Enter your 4-digit PIN." };
    }
    const before = await lockedFor(scope, userId);
    if (before) return locked(before);

    if (!(await isRight())) {
      const wrong = await store.add(triesKey(scope, userId), TRIES_LIVE_SEC);
      if (wrong < TRIES) {
        const left = TRIES - wrong;
        return { ok: false, code: "PIN_INVALID", status: 401, attemptsLeft: left, error: pinWrongText(left) };
      }
      // Many guesses at once make one lock: only the third of them sets it.
      return locked(wrong === TRIES ? await lock(scope, userId) : await lockedFor(scope, userId));
    }

    const keys = [triesKey(scope, userId), locksKey(scope, userId)];
    const [tries, locks] = await Promise.all(keys.map((key) => store.read(key)));
    // A right PIN sent together with many wrong ones is a guess that hit.
    if (tries.count >= TRIES) return locked(Math.max(1, tries.endsInSec));
    if (tries.count || locks.count) await store.forget(keys);
    return { ok: true };
  }

  async function clear(userId: string, scopes: PinScope[] = ["login", "pay"]) {
    await store.forget(scopes.flatMap((scope) => [triesKey(scope, userId), locksKey(scope, userId)]));
  }

  return { check, clear, lockedFor };
}

/** Kept in this process only: for tests, and for as long as Redis cannot be reached. */
export function memoryStore(now: () => number = Date.now): PinStore {
  const MAX_KEYS = 5000;
  const entries = new Map<string, { count: number; endsAt: number }>();

  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry && entry.endsAt <= now()) entries.delete(key);
    return entries.get(key);
  };
  const put = (key: string, count: number, livesSec: number) => {
    if (entries.size >= MAX_KEYS) {
      for (const old of entries.keys()) live(old);
      const oldest = entries.keys().next().value;
      if (entries.size >= MAX_KEYS && oldest) entries.delete(oldest);
    }
    entries.set(key, { count, endsAt: now() + livesSec * 1000 });
  };

  return {
    async read(key) {
      const entry = live(key);
      return { count: entry?.count ?? 0, endsInSec: entry ? Math.ceil((entry.endsAt - now()) / 1000) : 0 };
    },
    async add(key, livesSec) {
      const entry = live(key);
      if (entry) return ++entry.count;
      put(key, 1, livesSec);
      return 1;
    },
    async set(key, count, livesSec) {
      put(key, count, livesSec);
    },
    async forget(keys) {
      keys.forEach((key) => entries.delete(key));
    },
  };
}
