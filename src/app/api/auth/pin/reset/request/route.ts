import { requestOtp } from "@/lib/auth/otp";
import { findResetUser, waitForResetCode } from "@/lib/auth/pin-reset";
import { maskDestination } from "@/lib/auth/security-action";
import { privateJson } from "@/lib/http-cache";
import { waitText } from "@/lib/pin-feedback";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Starts a PIN reset at sign-in. The code always goes to the account's phone, also when
 * the customer signs in by email: an email inbox alone must not lead to the money.
 */
export async function POST(req: Request) {
  try {
    const limit = await checkRateLimit(`otp-req:${getClientIp(req)}`, { limit: 15, windowSec: 300 });
    if (!limit.allowed) {
      return privateJson(
        { error: "Too many verification requests. Wait a moment and try again.", cooldownSec: limit.retryAfterSec },
        { status: 429 }
      );
    }

    const found = await findResetUser(await req.json().catch(() => ({})));
    if ("refusal" in found) return found.refusal;
    const { user } = found;

    const wait = await waitForResetCode(user.phone);
    if (wait > 0) {
      return privateJson(
        { error: `Too many reset codes for this account. Try again in ${waitText(wait)}.`, code: "RESET_LIMIT" },
        { status: 429 }
      );
    }

    const sent = await requestOtp({
      phone: user.phone,
      purpose: "pin_reset",
      channels: "whatsapp",
      firstName: user.name?.split(" ")[0],
    });
    if (!sent.ok) {
      return privateJson(
        { error: sent.error, code: sent.cooldownSec ? undefined : "SEND_FAILED", cooldownSec: sent.cooldownSec },
        { status: sent.cooldownSec ? 429 : 502 }
      );
    }

    return privateJson({
      ok: true,
      phoneHint: maskDestination(user.phoneLocal, "phone"),
      channelHint: sent.channels.includes("sms") ? "SMS" : "WhatsApp",
      expiresInSec: sent.expiresInSec,
    });
  } catch (err) {
    console.error("[auth/pin/reset/request]", err);
    return privateJson({ error: "Could not send a code. Try again." }, { status: 500 });
  }
}
