import { isAgentApiEnabled } from "@/lib/features";
import { cleanEnv } from "@/lib/auth/google";
import { SESSION_IDLE_SEC } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { readPricingRules } from "@/lib/pricing/quote";
import { getSupportWhatsApp } from "@/lib/support";

const wholeNumber = (value: string | undefined) => Math.max(0, Math.floor(Number(value) || 0));

/**
 * What the phone app asks when it opens, before anybody signs in. An app older than
 * `minBuild` tells the customer to update and goes no further.
 */
export async function GET() {
  const [rules, whatsapp] = await Promise.all([readPricingRules(), getSupportWhatsApp()]);
  return privateJson({
    minBuild: wholeNumber(process.env.APP_ANDROID_MIN_BUILD),
    latestBuild: wholeNumber(process.env.APP_ANDROID_LATEST_BUILD),
    googleClientId: cleanEnv(process.env.GOOGLE_CLIENT_ID) ?? null,
    agentOpen: isAgentApiEnabled(),
    services: rules.services,
    lockAfterSec: SESSION_IDLE_SEC,
    whatsapp,
  });
}
