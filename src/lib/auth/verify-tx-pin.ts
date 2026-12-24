import "server-only";

import { checkPin } from "@/lib/auth/pin-lockout";
import type { PinCheck } from "@/lib/auth/pin-policy";

/**
 * Shared transaction / security PIN verification with lockout tracking.
 * Used across purchases, transfers, commission payouts, 2FA toggles, schedules, and API keys.
 */
export async function verifyTransactionPinWithLockout(
  userId: string,
  pin: string,
  pinHash: string | null | undefined
): Promise<PinCheck> {
  if (!pinHash) {
    return {
      ok: false,
      error: "Set a 4-digit transaction PIN first",
      code: "PIN_REQUIRED",
      status: 400,
    };
  }
  return checkPin("pay", userId, pin, pinHash);
}
