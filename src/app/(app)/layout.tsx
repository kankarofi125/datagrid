import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  getRequestHostFromHeaders,
  getSession,
  isLoggedInIdle,
  isStaffRole,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resolveAuthDestination } from "@/lib/domains";
import { AppShell } from "@/components/layout/AppShell";
import { InlineScript } from "@/components/motion/InlineScript";
import { ASKED_PATH_HEADER, loginPathTo } from "@/lib/after-login";
import { ARRIVAL_SCRIPT } from "@/lib/arrival";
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
  name: string;
  kycTier: string;
  phoneLocal: string;
  balance: number;
  needsPin: boolean;
  isActive: boolean;
  isStaff: boolean;
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, host, asked] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
    headers().then((list) => list.get(ASKED_PATH_HEADER)),
  ]);
  const loginDest = resolveAuthDestination(loginPathTo(asked), host);
  const setupPinDest = resolveAuthDestination(loginPathTo(asked, { setup: "pin" }), host);

  if (!session.isLoggedIn || !session.userId) {
    redirect(loginDest);
  }

  // Strictly isolate staff accounts from the customer app.
  if (session.adminUsername || isStaffRole(session.role)) {
    redirect("/api/auth/session/expire?next=/login");
  }

  // Idle check is read-only here. Cookie writes are forbidden in RSC layouts
  // (they throw and surface "This page couldn't finish loading").
  // Clearing the cookie happens in /api/auth/session/expire.
  if (isLoggedInIdle(session)) {
    const login = loginPathTo(asked, { session: "expired" });
    redirect(`/api/auth/session/expire?next=${encodeURIComponent(login)}`);
  }

  // Force PIN setup before the main app (no session.save in layout).
  if (session.needsPinSetup) {
    redirect(setupPinDest);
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
            name: "",
            kycTier: "T0",
            phoneLocal: "",
            balance: 0,
            needsPin: false,
            isActive: false,
            isStaff: false,
          };
        }
        if (isStaffRole(user.role)) {
          return {
            name: "",
            kycTier: "T0",
            phoneLocal: "",
            balance: 0,
            needsPin: false,
            isActive: true,
            isStaff: true,
          };
        }
        if (!user.pinHash) {
          return {
            name: user.name || "",
            kycTier: user.kycTier || "T0",
            phoneLocal: user.phoneLocal || "",
            balance: 0,
            needsPin: true,
            isActive: true,
            isStaff: false,
          };
        }
        return {
          name: user.name || "",
          kycTier: user.kycTier || "T0",
          phoneLocal: user.phoneLocal || "",
          balance: Number(
            user.wallets.find((w) => w.kind === "MAIN")?.balance ?? 0
          ),
          needsPin: false,
          isActive: true,
          isStaff: false,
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
  if (shell && (shell.isActive === false || shell.isStaff)) {
    redirect("/api/auth/session/expire?next=/login");
  }
  if (shell?.needsPin) {
    redirect(setupPinDest);
  }

  return (
    <>
      <InlineScript html={ARRIVAL_SCRIPT} />
      <AppShell
        name={shell?.name ?? ""}
        kycTier={shell?.kycTier ?? "T0"}
        balance={shell?.balance ?? 0}
        phone={shell?.phoneLocal ?? ""}
      >
        {children}
      </AppShell>
    </>
  );
}
