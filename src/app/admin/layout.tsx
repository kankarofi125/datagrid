import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ensureSuperAdminBootstrap } from "@/lib/admin";
import { getSession, isLoggedInIdle } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AdminShell } from "@/components/admin/AdminShell";
import { SessionIdleGuard } from "@/components/auth/SessionIdleGuard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const session = await getSession();
  const isStaffSession = Boolean(
    session.isLoggedIn &&
      session.userId &&
      session.adminUsername &&
      (session.role === "ADMIN" || session.role === "SUPER_ADMIN")
  );

  return {
    title: isStaffSession ? "Operations" : "Page not found",
    robots: {
      index: false,
      follow: false,
      nocache: true,
    },
  };
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session.isLoggedIn || !session.userId || !session.adminUsername) {
    notFound();
  }

  // Read-only idle check — no cookie writes in RSC.
  if (isLoggedInIdle(session)) {
    redirect("/api/auth/session/expire?next=/auth/admin?session=expired");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      role: true,
      isActive: true,
      phoneLocal: true,
      username: true,
      name: true,
    },
  });

  if (!user || (user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")) {
    notFound();
  }

  if (!user.isActive) {
    redirect("/api/auth/session/expire?next=/auth/admin");
  }

  const effectiveRole = await ensureSuperAdminBootstrap(session.userId, user.role);

  // Role drift: do not save session in layout (cookie mutation). Rely on next API touch.

  return (
    <>
      <SessionIdleGuard loginPath="/auth/admin?session=expired" />
      <AdminShell
        phone={user.phoneLocal}
        username={user.username}
        name={user.name}
        role={effectiveRole}
      >
        {children}
      </AdminShell>
    </>
  );
}
