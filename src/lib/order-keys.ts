/**
 * Every try of an order carries the same key until the server has said what became of it,
 * and the server takes money for a key only once. Keys of orders without an answer are kept
 * in the browser, so that trying again after a reload is still the same order.
 */

/** The part of localStorage this uses. */
export type KeyStore = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

export type Attempt = {
  key: string;
  /** Sent before without an answer: it may have been paid already. */
  unanswered: boolean;
  /** Where its key is kept. */
  readonly name: string;
};

/** What matters of a reply. */
type Heard = { ok: boolean; status: number; code?: string };

const PREFIX = "dg-order:";
const KEEP_MS = 24 * 60 * 60 * 1000;
/** Refusals that ended an order. After any other one, the same order can still be tried again. */
const ORDER_ENDED = ["INSUFFICIENT", "PROVIDER_FAILED", "IDEMPOTENCY_FAILED"];

function newKey(): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `web_${Date.now()}_${random}`;
}

/** cyrb53: 53 bits is plenty to tell a day of one customer's orders apart. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Phone and identity numbers are part of an order, so only a hash of it is ever stored. */
function nameOf(endpoint: string, order: object): string {
  // A name looked up a second time can come back different. The meter or card is the same.
  const what = Object.entries(order)
    .filter(([field, value]) => value !== undefined && field !== "customerName")
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return PREFIX + hash(JSON.stringify([endpoint, what]));
}

/**
 * Whether a reply tells what became of the order. The PIN, the sign-in and the limits are
 * checked before the server looks for an earlier try, so being refused for one of those says
 * nothing about a try that never got its answer.
 */
function isClear({ ok, status, code = "" }: Heard, unanswered: boolean): boolean {
  if (ok || ORDER_ENDED.includes(code)) return true;
  return !unanswered && status < 500 && code !== "RUNNING";
}

export function createOrderKeys(store: () => KeyStore, now: () => number = Date.now) {
  /** For browsers that keep nothing for us: safe until the page is left. */
  const memory = new Map<string, string>();

  function stored<T>(job: (storage: KeyStore) => T): T | null {
    try {
      return job(store());
    } catch {
      return null;
    }
  }

  function keyIn(saved: string | null | undefined): string | null {
    try {
      const { key, at } = JSON.parse(saved || "{}") ?? {};
      return typeof key === "string" && Math.abs(now() - at) < KEEP_MS ? key : null;
    } catch {
      return null;
    }
  }

  function forgetOld(storage: KeyStore) {
    const names = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const name of names) {
      if (name?.startsWith(PREFIX) && !keyIn(storage.getItem(name))) storage.removeItem(name);
    }
  }

  function forget(name: string) {
    memory.delete(name);
    stored((storage) => storage.removeItem(name));
  }

  return {
    /** Starts an order, or picks it up again if it was sent before and never got an answer. */
    open(endpoint: string, order: object): Attempt {
      const name = nameOf(endpoint, order);
      const earlier = keyIn(stored((storage) => storage.getItem(name))) ?? keyIn(memory.get(name));
      return { name, key: earlier ?? newKey(), unanswered: earlier !== null };
    },

    /** Call right before the order leaves: from then on its answer can get lost. */
    sending({ name, key }: Attempt): void {
      const saved = JSON.stringify({ key, at: now() });
      stored(forgetOld);
      const kept = stored((storage) => {
        storage.setItem(name, saved);
        return true;
      });
      if (!kept) memory.set(name, saved);
    },

    /** Takes in the server's reply, or null when none came that could be read. */
    heard(attempt: Attempt, reply: Heard | null): void {
      if (!reply || !isClear(reply, attempt.unanswered)) {
        attempt.unanswered = true;
        return;
      }
      forget(attempt.name);
      if (!reply.ok && !ORDER_ENDED.includes(reply.code ?? "")) return;
      attempt.key = newKey();
      attempt.unanswered = false;
    },
  };
}

export const orderKeys = createOrderKeys(() => window.localStorage);
