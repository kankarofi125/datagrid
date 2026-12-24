import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { closeAccount, closingState } from "@/lib/customer/close-account";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { formatNaira } from "@/lib/money";
import { getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Whether the account can be closed now, and what is left in it. */
export async function GET() {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  return privateJson(await closingState(session.userId));
}

/** Closes the customer's own account for good. Takes the PIN, and `giveUp` when money is left. */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });
  const { userId } = session;

  const body = await req.json().catch(() => ({}));
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { pinHash: true } });
  const pin = await verifyTransactionPinWithLockout(userId, String(body.pin || ""), user?.pinHash);
  if (!pin.ok) {
    return privateJson(
      { error: pin.error, code: pin.code, attemptsLeft: pin.attemptsLeft, retryAfterSec: pin.retryAfterSec },
      { status: pin.status }
    );
  }

  const before = await closingState(userId);
  if (before.blocked) return privateJson({ error: before.blocked, code: "NOT_YET" }, { status: 409 });
  if (before.left > 0 && body.giveUp !== true) {
    return privateJson(
      { error: `${formatNaira(before.left)} is left in your wallet. Tell us that you give it up.`, code: "MONEY_LEFT", left: before.left },
      { status: 409 }
    );
  }

  const done = await closeAccount(userId, before.left, getClientIp(req));
  if (done.blocked) return privateJson({ error: done.blocked, code: "NOT_YET" }, { status: 409 });
  return privateJson({ ok: true });
}
