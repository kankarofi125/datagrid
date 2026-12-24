import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ensureSuperAdminBootstrap } from "@/lib/admin";
import { getAdminRailTelemetry } from "@/lib/admin-telemetry";
import {
  getAdminSession,
  getRequestHostFromHeaders,
  isLoggedInIdle,
  isStaffRole,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { classifyHost, resolveAdminLoginPath } from "@/lib/domains";
import { AdminShell } from "@/components/admin/AdminShell";
import { SessionIdleGuard } from "@/components/auth/SessionIdleGuard";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const session = await getAdminSession();
  const isStaffSession = Boolean(
    session.isLoggedIn &&
      session.userId &&
      session.adminUsername &&
      isStaffRole(session.role)
  );

  return {
    title: isStaffSession ? "Overview · DataGrid Admin" : "DataGrid Admin",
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
  const [session, host] = await Promise.all([
    getAdminSession(),
    getRequestHostFromHeaders(),
  ]);
  const isAdminHost = classifyHost(host) === "admin";
  const loginPath = resolveAdminLoginPath(host);
  const expiredLoginPath = resolveAdminLoginPath(host, "session=expired");

  if (!session.isLoggedIn || !session.userId || !session.adminUsername) {
    if (isAdminHost) {
      redirect(loginPath);
    }
    notFound();
  }

  // Read-only idle check — no cookie writes in RSC.
  if (isLoggedInIdle(session)) {
    redirect(
      `/api/auth/admin/session/expire?next=${encodeURIComponent(expiredLoginPath)}`
    );
  }

  const [user, openDisputes, railSummary] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        role: true,
        isActive: true,
        phoneLocal: true,
        username: true,
        name: true,
      },
    }),
    prisma.dispute
      .count({ where: { status: { in: ["OPEN", "INVESTIGATING"] } } })
      .catch(() => 0),
    getAdminRailTelemetry(),
  ]);

  if (!user || !isStaffRole(user.role)) {
    if (isAdminHost) {
      redirect(
        `/api/auth/admin/session/expire?next=${encodeURIComponent(loginPath)}`
      );
    }
    notFound();
  }

  if (!user.isActive) {
    redirect(
      `/api/auth/admin/session/expire?next=${encodeURIComponent(loginPath)}`
    );
  }

  const effectiveRole = await ensureSuperAdminBootstrap(
    session.userId,
    user.role
  );

  return (
    <>
      <SessionIdleGuard
        expireEndpoint="/api/auth/admin/session/expire"
        loginPath={expiredLoginPath}
      />
      <AdminShell
        phone={user.phoneLocal}
        username={user.username}
        name={user.name}
        role={effectiveRole}
        telemetry={{
          openDisputes,
          providerFloatNgn: railSummary.knownBalanceCount > 0 ? railSummary.totalFloatNgn : null,
          healthyRails: railSummary.healthyCount,
          // One that has not been asked yet is not a sick one.
          checkedRails: railSummary.rails.filter((rail) => rail.status !== "IDLE").length,
        }}
      >
        {children}
      </AdminShell>
    </>
  );
}
