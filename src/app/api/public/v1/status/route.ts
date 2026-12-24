import { afterResponse } from "@/lib/after-response";
import { resolveApiKey, hasScope } from "@/lib/api-keys";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { AGENT_API_DISABLED_MESSAGE, isAgentApiEnabled } from "@/lib/features";
import { isOpen } from "@/lib/orders/settle";
import { checkOrder } from "@/lib/orders/watch";
import { checkRateLimit } from "@/lib/rate-limit";

/** GET /api/public/v1/status?orderRef=DG-... (requires status:read) or wallet balance (requires wallet:read) */
export async function GET(req: Request) {
  if (!isAgentApiEnabled()) {
    return privateJson({ error: AGENT_API_DISABLED_MESSAGE }, { status: 503 });
  }
  const auth = await resolveApiKey(req.headers.get("authorization"));
  if (!auth) {
    return privateJson({ error: "Invalid API key" }, { status: 401 });
  }

  const rl = await checkRateLimit(`pub-api:${auth.apiKeyId}`, {
    limit: 120,
    windowSec: 60,
  });
  if (!rl.allowed) {
    return privateJson({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const orderRef = searchParams.get("orderRef")?.trim();

  if (orderRef) {
    if (!hasScope(auth.scopes, "status:read")) {
      return privateJson({ error: "Scope status:read required" }, { status: 403 });
    }
    const tx = await prisma.transaction.findFirst({
      where: { orderRef, userId: auth.userId },
    });
    if (!tx) {
      return privateJson({ error: "Not found" }, { status: 404 });
    }
    if (isOpen(tx)) {
      afterResponse(async () => {
        await checkOrder(tx.id);
      });
    }
    return privateJson({
      orderRef: tx.orderRef,
      status: tx.status,
      service: tx.service,
      amount: Number(tx.amount),
      phone: tx.phone,
      token: tx.token,
      deliveredAt: tx.deliveredAt,
    });
  }

  if (!hasScope(auth.scopes, "wallet:read")) {
    return privateJson({ error: "Scope wallet:read required" }, { status: 403 });
  }

  const wallet = auth.user.wallets.find((w) => w.kind === "MAIN");
  return privateJson({
    balance: Number(wallet?.balance ?? 0),
    currency: "NGN",
    role: auth.user.role,
  });
}
