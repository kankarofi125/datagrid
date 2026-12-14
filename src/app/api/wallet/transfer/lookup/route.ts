import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { toE164, toLocalPhone } from "@/lib/phone";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * Authenticated wallet-transfer recipient lookup by phone number.
 * Returns the recipient's display name for sender confirmation before PIN entry.
 */
export async function GET(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`wallet-xfer-lookup:${session.userId}`, {
    limit: 30,
    windowSec: 300,
  });
  if (!rl.allowed) {
    return privateJson(
      { error: "Too many lookups. Wait a moment and try again." },
      { status: 429 }
    );
  }

  const url = new URL(req.url);
  const rawPhone = String(url.searchParams.get("phone") || "").trim();
  const local = toLocalPhone(rawPhone);
  const e164 = local ? toE164(local) : null;
  if (!local || !e164) {
    return privateJson(
      { error: "Enter a valid 11-digit Nigerian phone number." },
      { status: 400 }
    );
  }

  const recipient = await prisma.user.findFirst({
    where: { OR: [{ phoneLocal: local }, { phone: e164 }] },
    select: {
      id: true,
      name: true,
      phoneLocal: true,
      isActive: true,
    },
  });

  if (!recipient || !recipient.isActive) {
    return privateJson(
      { error: "No active DataGrid account found for this number." },
      { status: 404 }
    );
  }

  if (recipient.id === session.userId) {
    return privateJson(
      { error: "You cannot send money to your own account." },
      { status: 400 }
    );
  }

  const cleanName = recipient.name?.trim() || "";
  return privateJson({
    ok: true,
    recipient: {
      name: cleanName || "DataGrid User",
      hasName: Boolean(cleanName),
      phone: recipient.phoneLocal || local,
    },
  });
}
