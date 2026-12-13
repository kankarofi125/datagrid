import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

export async function GET() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ isLoggedIn: false });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: {
      wallets: true,
    },
  });
  if (!user || !user.isActive) {
    return privateJson({ isLoggedIn: false });
  }
  const main = user.wallets.find((w) => w.kind === "MAIN");
  return privateJson({
    isLoggedIn: true,
    needsPinSetup: !user.pinHash,
    user: {
      id: user.id,
      phone: user.phoneLocal,
      name: user.name,
      role: user.role,
      referralCode: user.referralCode,
      balance: Number(main?.balance ?? 0),
    },
  });
}
