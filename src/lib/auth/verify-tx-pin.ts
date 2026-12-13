import "server-only";

import { verifyPin } from "@/lib/auth/pin";
import {
  clearLoginFailures,
  getLoginLockStatus,
  recordLoginFailure,
} from "@/lib/auth/login-lockout";

export type VerifyTxPinResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      code: "PIN_REQUIRED" | "PIN_LOCKED" | "PIN_INVALID";
      status: number;
      attemptsLeft?: number;
      retryAfterSec?: number;
    };

/**
 * Shared transaction / security PIN verification with atomic lockout tracking.
 * Used across purchases, transfers, commission payouts, 2FA toggles, schedules, and API keys.
 */
export async function verifyTransactionPinWithLockout(
  userId: string,
  pin: string,
  pinHash: string | null | undefined,
  namespace = "tx-pin"
): Promise<VerifyTxPinResult> {
  if (!pinHash) {
    return {
      ok: false,
      error: "Set a 4-digit transaction PIN first",
      code: "PIN_REQUIRED",
      status: 400,
    };
  }

  const lock = await getLoginLockStatus(namespace, userId);
  if (lock.locked) {
    const mins = Math.max(1, Math.ceil(lock.retryAfterSec / 60));
    return {
      ok: false,
      error: `Too many wrong PIN attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`,
      code: "PIN_LOCKED",
      status: 429,
      retryAfterSec: lock.retryAfterSec,
    };
  }

  const valid = await verifyPin(pin, pinHash);
  if (!valid) {
    const fail = await recordLoginFailure(namespace, userId);
    if (fail.locked) {
      const mins = Math.max(1, Math.ceil((fail.retryAfterSec || 900) / 60));
      return {
        ok: false,
        error: `Too many wrong PIN attempts. Locked for ${mins} minutes.`,
        code: "PIN_LOCKED",
        status: 429,
        attemptsLeft: 0,
        retryAfterSec: fail.retryAfterSec,
      };
    }
    return {
      ok: false,
      error: `Incorrect PIN. ${fail.attemptsLeft} attempt${fail.attemptsLeft === 1 ? "" : "s"} left.`,
      code: "PIN_INVALID",
      status: 401,
      attemptsLeft: fail.attemptsLeft,
    };
  }

  await clearLoginFailures(namespace, userId);
  return { ok: true };
}
