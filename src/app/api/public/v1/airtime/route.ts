import { resolveApiKey, hasScope } from "@/lib/api-keys";
import { purchaseWithWallet } from "@/lib/transactions/purchase";
import { isAgentRole } from "@/lib/commissions";
import { privateJson } from "@/lib/http-cache";
import { AGENT_API_DISABLED_MESSAGE, isAgentApiEnabled } from "@/lib/features";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  if (!isAgentApiEnabled()) {
    return privateJson({ error: AGENT_API_DISABLED_MESSAGE }, { status: 503 });
  }
  const auth = await resolveApiKey(req.headers.get("authorization"));
  if (!auth) {
    return privateJson({ error: "Invalid API key" }, { status: 401 });
  }
  const rl = await checkRateLimit(`pub-api:${auth.apiKeyId}`, {
    limit: 60,
    windowSec: 60,
  });
  if (!rl.allowed) {
    return privateJson({ error: "Rate limit exceeded" }, { status: 429 });
  }
  if (!hasScope(auth.scopes, "airtime:buy")) {
    return privateJson({ error: "Scope airtime:buy required" }, { status: 403 });
  }
  if (!isAgentRole(auth.user.role)) {
    return privateJson({ error: "Agent role required" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const result = await purchaseWithWallet({
    userId: auth.userId,
    service: "AIRTIME",
    phone: String(body.phone || ""),
    amount: Number(body.amount || 0),
    networkCode: body.networkCode ? String(body.networkCode) : undefined,
    pin: String(body.pin || ""),
    idempotencyKey: body.idempotencyKey
      ? String(body.idempotencyKey)
      : undefined,
  });

  if (!result.ok) {
    return privateJson(
      {
        error: result.error,
        code: "code" in result ? result.code : undefined,
        attemptsLeft: "attemptsLeft" in result ? result.attemptsLeft : undefined,
        retryAfterSec: "retryAfterSec" in result ? result.retryAfterSec : undefined,
      },
      { status: result.status }
    );
  }

  return privateJson({
    ok: true,
    orderRef: result.transaction.orderRef,
    status: result.transaction.status,
    amount: result.transaction.amount,
    phone: result.transaction.phone,
    balance: result.balance,
  });
}
