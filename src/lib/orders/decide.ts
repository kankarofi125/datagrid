import type { OrderAnswer } from "@/lib/vtu/order-answer";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** A customer never waits longer than this for their money. */
export const LIMIT = DAY;
/**
 * When this way of settling orders went live. Orders from before it were left waiting for
 * someone to look at them, and some of those were delivered: only a plain answer from the
 * provider can end one, never the clock or a list that no longer shows it.
 */
export const SETTLES_ITSELF_FROM = new Date("2026-12-24T04:02:00Z");
export const isFromBefore = (order: { createdAt: Date }) => order.createdAt < SETTLES_ITSELF_FROM;
/** How long to wait for a token or pin once the provider says "delivered". */
const CODE_WAIT = 30 * MINUTE;
/** "Never received" has to be heard this many times, this far apart, on an order this old. */
const MISSING_TIMES = 3;
const MISSING_APART = 3 * MINUTE;
const MISSING_AGE = 10 * MINUTE;

/** What has been asked about a waiting order so far. */
export type CheckState = {
  asked: number;
  /** Times in a row the provider had no such order, and when that was last counted. */
  missing: number;
  missingAt?: string;
  /** It said "delivered" and has not taken that back: only the token or pin is still missing. */
  delivered?: boolean;
  nextAt?: string;
  last?: OrderAnswer["verdict"];
  said?: string;
};

export type RefundReason = "failed" | "not_found" | "limit";
export type Decision =
  | { do: "deliver" }
  | { do: "refund"; why: RefundReason }
  | { do: "wait"; check: CheckState };

function gapAt(age: number): number {
  if (age < 20_000) return 5_000;
  if (age < MINUTE) return 10_000;
  if (age < 10 * MINUTE) return MINUTE;
  if (age < 60 * MINUTE) return 5 * MINUTE;
  if (age < 6 * 60 * MINUTE) return 15 * MINUTE;
  return 30 * MINUTE;
}

/** What to do with a waiting order now that the provider has been asked. */
export function decide(
  order: { createdAt: Date; needsCode: boolean },
  check: CheckState | undefined,
  answer: OrderAnswer,
  now = new Date()
): Decision {
  const age = now.getTime() - order.createdAt.getTime();
  const { verdict } = answer;
  const before = isFromBefore(order);

  const delivered =
    verdict === "delivered" || (check?.delivered && verdict !== "working" && verdict !== "failed");
  if (delivered && (!order.needsCode || answer.token || age >= CODE_WAIT)) return { do: "deliver" };
  if (verdict === "failed") return { do: "refund", why: "failed" };

  let missing = check?.missing ?? 0;
  let missingAt = check?.missingAt;
  if (verdict === "not_found") {
    if (!missingAt || now.getTime() - new Date(missingAt).getTime() >= MISSING_APART) {
      missing += 1;
      missingAt = now.toISOString();
    }
    if (missing >= MISSING_TIMES && age >= MISSING_AGE && !delivered && !before) {
      return { do: "refund", why: "not_found" };
    }
  } else if (verdict !== "no_answer") {
    missing = 0;
    missingAt = undefined;
  }
  if (age >= LIMIT && !before) return { do: "refund", why: "limit" };

  const nextAt =
    before && !delivered
      ? now.getTime() + DAY
      : Math.min(now.getTime() + gapAt(age), order.createdAt.getTime() + LIMIT);
  return {
    do: "wait",
    check: {
      asked: (check?.asked ?? 0) + 1,
      missing,
      missingAt,
      delivered: delivered || undefined,
      nextAt: new Date(nextAt).toISOString(),
      last: verdict,
      said: answer.said,
    },
  };
}
