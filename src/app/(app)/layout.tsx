import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, isLoggedInIdle } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/layout/AppShell";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

type ShellData = {
  phoneLocal: string;
  balance: number;
  needsPin: boolean;
  isActive: boolean;
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session.isLoggedIn || !session.userId) {
    redirect("/login");
  }

  // Idle check is read-only here. Cookie writes are forbidden in RSC layouts
  // (they throw and surface "This page couldn't finish loading").
  // Clearing the cookie happens in /api/auth/session/expire.
  if (isLoggedInIdle(session)) {
    redirect("/api/auth/session/expire?next=/login?session=expired");
  }

  // Force PIN setup before the main app (no session.save in layout).
  if (session.needsPinSetup) {
    redirect("/login?setup=pin");
  }

  let shell: ShellData | null = null;
  try {
    shell = await cached<ShellData>(
      CacheKeys.appShell(session.userId),
      async () => {
        const user = await prisma.user.findUnique({
          where: { id: session.userId },
          include: { wallets: true },
        });
        if (!user || !user.isActive) {
          return {
            phoneLocal: "",
            balance: 0,
            needsPin: false,
            isActive: false,
          };
        }
        if (!user.pinHash) {
          return {
            phoneLocal: user.phoneLocal || "",
            balance: 0,
            needsPin: true,
            isActive: true,
          };
        }
        return {
          phoneLocal: user.phoneLocal || "",
          balance: Number(
            user.wallets.find((w) => w.kind === "MAIN")?.balance ?? 0
          ),
          needsPin: false,
          isActive: true,
        };
      },
      {
        ttl: CacheTTL.realtime,
        tags: [CacheTags.wallet(session.userId)],
      }
    );
  } catch {
    /* db may be temporarily unreachable */
  }

  // Keep redirects OUTSIDE try/catch — Next.js redirect() throws NEXT_REDIRECT.
  if (shell && shell.isActive === false) {
    redirect("/api/auth/session/expire?next=/login");
  }
  if (shell?.needsPin) {
    redirect("/login?setup=pin");
  }

  return (
    <AppShell balance={shell?.balance ?? 0} phone={shell?.phoneLocal ?? ""}>
      {children}
    </AppShell>
  );
}
