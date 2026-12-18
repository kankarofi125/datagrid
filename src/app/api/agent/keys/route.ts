import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { createApiKey } from "@/lib/api-keys";
import { isAgentRole } from "@/lib/commissions";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { AGENT_API_DISABLED_MESSAGE, isAgentApiEnabled } from "@/lib/features";
import { privateJson } from "@/lib/http-cache";

const MAX_ACTIVE_KEYS = 5;

export async function GET() {
  if (!isAgentApiEnabled()) {
    return privateJson({ error: AGENT_API_DISABLED_MESSAGE }, { status: 503 });
  }
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !isAgentRole(user.role)) {
    return privateJson(
      { error: "Agent tier required for API keys" },
      { status: 403 }
    );
  }

  const data = await cached(
    CacheKeys.agentKeys(session.userId),
    async () => {
      const keys = await prisma.apiKey.findMany({
        where: { userId: session.userId, revokedAt: null },
        orderBy: { createdAt: "desc" },
      });

      return {
        keys: keys.map((key) => ({
          id: key.id,
          name: key.name,
          keyPrefix: key.keyPrefix,
          scopes: JSON.parse(key.scopes) as string[],
          lastUsedAt: key.lastUsedAt,
          createdAt: key.createdAt,
        })),
      };
    },
    { ttl: CacheTTL.user, tags: [CacheTags.agentKeys(session.userId)] }
  );

  return privateJson(data);
}

export async function POST(req: Request) {
  if (!isAgentApiEnabled()) {
    return privateJson({ error: AGENT_API_DISABLED_MESSAGE }, { status: 503 });
  }
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !isAgentRole(user.role)) {
    return privateJson(
      { error: "Agent tier required. Hit lifetime volume threshold to unlock." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const pin = String(body.pin || "");
  const pinCheck = await verifyTransactionPinWithLockout(
    user.id,
    pin,
    user.pinHash
  );
  if (!pinCheck.ok) {
    return privateJson(
      {
        error:
          pinCheck.code === "PIN_LOCKED" || pinCheck.code === "PIN_INVALID"
            ? pinCheck.error
            : "Enter your transaction PIN to create an API key.",
        code: pinCheck.code,
        attemptsLeft: pinCheck.attemptsLeft,
        retryAfterSec: pinCheck.retryAfterSec,
      },
      { status: pinCheck.status }
    );
  }

  const activeCount = await prisma.apiKey.count({
    where: { userId: session.userId, revokedAt: null },
  });
  if (activeCount >= MAX_ACTIVE_KEYS) {
    return privateJson(
      { error: `Maximum of ${MAX_ACTIVE_KEYS} active API keys reached. Revoke an old key first.` },
      { status: 400 }
    );
  }

  const name = String(body.name || "Default key").trim().slice(0, 64) || "Default key";
  const created = await createApiKey({ userId: session.userId, name });
  await invalidate(CacheTags.agentKeys(session.userId), true);

  return privateJson({
    ok: true,
    key: {
      id: created.id,
      name: created.name,
      keyPrefix: created.keyPrefix,
      scopes: created.scopes,
      createdAt: created.createdAt,
    },
    /** Shown once only */
    rawKey: created.rawKey,
  });
}

export async function DELETE(req: Request) {
  if (!isAgentApiEnabled()) {
    return privateJson({ error: AGENT_API_DISABLED_MESSAGE }, { status: 503 });
  }
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  await prisma.apiKey.updateMany({
    where: { id, userId: session.userId },
    data: { revokedAt: new Date() },
  });
  await invalidate(CacheTags.agentKeys(session.userId), true);

  return privateJson({ ok: true });
}
