import { requireUser } from "@/lib/auth/session";
import { isValidPin } from "@/lib/auth/pin";
import { checkPin } from "@/lib/auth/pin-lockout";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

/**
 * Whether this is the PIN of the customer who is signed in. The phone app asks when it
 * was left alone, and before a fingerprint may stand in for the PIN. Wrong ones count
 * towards the same lock as signing in.
 */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const pin = String(body.pin || "");
  if (!isValidPin(pin)) return privateJson({ error: "PIN must be 4 digits" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { pinHash: true } });
  if (!user?.pinHash) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const check = await checkPin("login", session.userId, pin, user.pinHash);
  if (check.ok) return privateJson({ ok: true });
  return privateJson(
    {
      error: check.error,
      code: check.code,
      attemptsLeft: check.attemptsLeft,
      retryAfterSec: check.retryAfterSec,
    },
    { status: check.status }
  );
}
