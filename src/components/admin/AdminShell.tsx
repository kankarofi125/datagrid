"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ADMIN_NAV } from "@/components/admin/admin-nav";
import { AdminBottomTabBar } from "@/components/admin/AdminBottomTabBar";
import { NotificationBell } from "@/components/layout/NotificationBell";
import {
  FloatingDesktopHeader,
  FloatingMobileHeader,
} from "@/components/layout/ShellHeaders";
import {
  ShellMenuButton,
  ShellMobileMenuPanel,
} from "@/components/layout/ShellMobileMenu";
import { isShellNavActive } from "@/components/layout/shell-nav";
import { ShellSidebar } from "@/components/layout/ShellSidebar";
import { AdminProviders } from "@/components/providers/AppProviders";
import {
  RealtimeDot,
  useRealtimeStatus,
} from "@/components/realtime/RealtimeProvider";
import { Button } from "@/components/ui/Button";
import { performClientLogout } from "@/lib/auth/client-logout";
import { resolveAdminLoginPath } from "@/lib/domains";

export function AdminShell({
  children,
  phone,
  username,
  name,
  role,
}: {
  children: React.ReactNode;
  phone: string;
  username?: string | null;
  name?: string | null;
  role?: string | null;
}) {
  return (
    <AdminProviders>
      <AdminShellContent
        phone={phone}
        username={username}
        name={name}
        role={role}
      >
        {children}
      </AdminShellContent>
    </AdminProviders>
  );
}

function AdminShellContent({
  children,
  phone,
  username,
  name,
  role,
}: {
  children: React.ReactNode;
  phone: string;
  username?: string | null;
  name?: string | null;
  role?: string | null;
}) {
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { connected } = useRealtimeStatus();
  const identity = name || username || phone || "Administrator";
  const roleLabel = role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN";
  const activeItem = ADMIN_NAV.find((item) => isShellNavActive(path, item));

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setMenuOpen(false);
    await performClientLogout("/api/auth/admin/logout", resolveAdminLoginPath());
  }

  return (
    <div className="admin-app min-h-screen bg-paper lg:flex">
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
        <ShellSidebar
          items={ADMIN_NAV}
          homeHref="/admin"
          brand="DG ERP"
          subtitle="CONTROL ROOM"
          identity={identity}
          ariaLabel="Admin ERP"
          actionLabel="Sign out"
          onAction={logout}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <FloatingMobileHeader
          menu={
            <ShellMenuButton
              label="Open admin menu"
              expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            />
          }
          eyebrow={
            <span className="flex items-center gap-1.5">
              <RealtimeDot />
              DG ERP · {connected ? "LIVE" : "CONNECTING"}
            </span>
          }
          detail={`${activeItem?.label || "Command"} · ${identity}`}
          trailing={
            <NotificationBell tone="inverse" historyHref="/admin/transactions" />
          }
        />

        <FloatingDesktopHeader
          kicker={
            <span className="flex items-center gap-1.5">
              <RealtimeDot />
              DATAGRID ERP · {connected ? "LIVE" : "CONNECTING"}
            </span>
          }
          title={activeItem?.label || "Command"}
          trailing={
            <>
              <span className="hidden max-w-52 truncate font-mono-num text-[9px] text-ink/42 xl:block">
                {identity} · {roleLabel}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={logout}
                disabled={signingOut}
                loading={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </>
          }
        />

        <ShellMobileMenuPanel
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          title="ERP MENU"
          items={ADMIN_NAV}
          ariaLabel="Admin destinations"
          summary={
            <div className="rounded-xl bg-green-deep p-3 text-paper">
              <p className="flex items-center gap-2 font-mono-num text-[9px] tracking-[0.14em] text-amber">
                <RealtimeDot />
                CONTROL ROOM · {connected ? "LIVE" : "CONNECTING"}
              </p>
              <p className="mt-2 truncate text-xs text-paper/58">
                {identity} · {roleLabel}
              </p>
            </div>
          }
          footer={
            <div className="space-y-2">
              <Button
                fullWidth
                variant="amber"
                onClick={logout}
                disabled={signingOut}
                loading={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </div>
          }
        />

        <main id="main" className="min-w-0 flex-1 bg-paper pb-tabbar lg:bg-canvas lg:pb-0">
          <div className="mx-auto w-full max-w-lg px-3 py-4 lg:max-w-[1400px] lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>

      <AdminBottomTabBar />
    </div>
  );
}
