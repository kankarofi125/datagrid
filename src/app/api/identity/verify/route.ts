import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { agreedAmount } from "@/lib/pricing/quote";
import { checkRateLimit } from "@/lib/rate-limit";
import { purchaseIdentityVerification } from "@/lib/transactions/purchase-identity";

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`identity:${session.userId}`, {
    limit: 30,
    windowSec: 300,
  });
  if (!rl.allowed) {
    return privateJson(
      {
        error: `Too many verification requests. Please retry in ${rl.retryAfterSec}s.`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const result = await purchaseIdentityVerification({
    userId: session.userId,
    serviceCode: String(body.serviceCode || ""),
    identifier: String(body.identifier || ""),
    companyType: body.companyType ? String(body.companyType) : undefined,
    consent: body.consent === true,
    expectedAmount: agreedAmount(body.expectedAmount),
    pin: String(body.pin || ""),
    idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
  });

  if (!result.ok) {
    return privateJson(
      {
        error: result.error,
        code: "code" in result ? result.code : undefined,
        attemptsLeft: "attemptsLeft" in result ? result.attemptsLeft : undefined,
        retryAfterSec: "retryAfterSec" in result ? result.retryAfterSec : undefined,
        amount: "amount" in result ? result.amount : undefined,
        balance: "balance" in result ? result.balance : undefined,
        refunded: "refunded" in result ? result.refunded : undefined,
      },
      { status: result.status }
    );
  }

  return privateJson({
    ok: true,
    balance: "balance" in result ? result.balance : undefined,
    transaction: result.transaction,
    verification: result.verification,
  });
}
