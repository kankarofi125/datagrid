"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ADMIN_NAV,
  isAdminNavActive,
  resolveActiveAdminItem,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminBottomTabBar } from "@/components/admin/AdminBottomTabBar";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { AdminProviders } from "@/components/providers/AppProviders";
import {
  RealtimeDot,
  useRealtimeStatus,
} from "@/components/realtime/RealtimeProvider";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAdminLoginPath } from "@/lib/domains";
import { formatNaira } from "@/lib/money";

export type AdminShellTelemetry = {
  openDisputes: number;
  providerFloatNgn: number;
  healthyRails: number;
  enabledRails: number;
};

const NAV_GROUPS: readonly AdminNavItem["group"][] = [
  "CORE",
  "OPERATIONS",
  "INFRASTRUCTURE",
  "GOVERNANCE",
];

export function AdminShell({
  children,
  phone,
  username,
  name,
  role,
  telemetry,
}: {
  children: React.ReactNode;
  phone: string;
  username?: string | null;
  name?: string | null;
  role?: string | null;
  telemetry?: AdminShellTelemetry;
}) {
  return (
    <AdminProviders>
      <AdminShellContent
        phone={phone}
        username={username}
        name={name}
        role={role}
        telemetry={telemetry}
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
  telemetry,
}: {
  children: React.ReactNode;
  phone: string;
  username?: string | null;
  name?: string | null;
  role?: string | null;
  telemetry?: AdminShellTelemetry;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { connected } = useRealtimeStatus();

  const identity = name || username || phone || "Administrator";
  const initials = identity
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2) || "DG";
  const roleLabel = role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN";
  const activeItem = resolveActiveAdminItem(pathname);

  const openDisputes = telemetry?.openDisputes ?? 0;
  const providerFloatNgn = telemetry?.providerFloatNgn ?? 0;
  const healthyRails = telemetry?.healthyRails ?? 0;
  const enabledRails = telemetry?.enabledRails ?? 0;

  // Global ⌘K / Ctrl+K shortcut for instant command search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setDrawerOpen(false);
    await performClientLogout("/api/auth/admin/logout", resolveAdminLoginPath());
  }

  function renderNavList(onSelect?: () => void) {
    return (
      <nav aria-label="Admin ERP navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          const groupItems = ADMIN_NAV.filter((i) => i.group === group);
          return (
            <div key={group}>
              <p className="font-mono-num mb-1.5 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-paper/35">
                {group}
              </p>
              <ul className="space-y-0.5">
                {groupItems.map((item) => {
                  const active = isAdminNavActive(pathname, item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onSelect}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all",
                          active
                            ? "bg-white/[0.1] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ring-1 ring-white/[0.09]"
                            : "text-paper/68 hover:bg-white/[0.05] hover:text-white"
                        )}
                      >
                        {active ? (
                          <span
                            className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[#2dd48f]"
                            aria-hidden
                          />
                        ) : null}
                        <span className="flex min-w-0 items-center gap-2.5">
                          <AdminIcon
                            name={item.icon}
                            className={cn(
                              "h-[16px] w-[16px] shrink-0 transition-colors",
                              active
                                ? "text-[#4ade80]"
                                : "text-paper/45 group-hover:text-paper/80"
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        {item.badgeKey === "disputes" && openDisputes > 0 ? (
                          <span className="font-mono-num shrink-0 rounded-full bg-amber/20 px-1.5 py-0.5 text-[10px] font-bold text-amber">
                            {openDisputes}
                          </span>
                        ) : null}

                        {item.badgeKey === "rails" && enabledRails > 0 ? (
                          <span className="font-mono-num inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold text-[#5eead4]">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                healthyRails > 0 ? "bg-[#34d399]" : "bg-amber"
                              )}
                            />
                            {healthyRails}/{enabledRails}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="admin-app erp-canvas min-h-screen text-ink lg:flex">
      {/* ── Desktop Executive Sidebar ── */}
      <aside className="erp-sidebar hidden w-[240px] shrink-0 flex-col border-r border-white/[0.08] text-paper lg:sticky lg:top-0 lg:flex lg:h-screen">
        {/* Brand header */}
        <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4 py-4">
          <Link
            href="/admin"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#168653] to-[#0a3c29] font-mono-num text-xs font-bold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] ring-1 ring-[#34d399]/30"
            aria-label="DataGrid ERP home"
          >
            DG
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[14px] font-semibold tracking-[-0.02em] text-white">
                DataGrid
              </span>
              <span className="font-mono-num rounded bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-paper/65">
                ERP
              </span>
            </div>
            <span className="font-mono-num mt-0.5 inline-block rounded-full bg-amber/15 px-1.5 py-px text-[8.5px] font-bold tracking-[0.14em] text-amber">
              {roleLabel}
            </span>
          </div>
        </div>

        {renderNavList()}

        {/* Pinned Provider Float readout + Staff Profile */}
        <div className="space-y-2.5 border-t border-white/[0.08] p-3">
          <Link
            href="/admin/providers"
            className="block rounded-xl border border-white/[0.08] bg-white/[0.045] px-3 py-2.5 transition hover:border-white/[0.16] hover:bg-white/[0.07]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.12em] text-paper/45">
                Provider Float
              </span>
              <span className="font-mono-num text-[9.5px] font-semibold text-[#4ade80]">
                {enabledRails > 0 ? `${healthyRails}/${enabledRails} live` : "Rails"}
              </span>
            </div>
            <p className="font-mono-num mt-1 text-[14px] font-semibold text-white tabular-nums">
              {formatNaira(providerFloatNgn, { compact: true })}
            </p>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#168653] to-[#34d399]"
                style={{
                  width: `${
                    enabledRails > 0
                      ? Math.max(12, Math.round((healthyRails / enabledRails) * 100))
                      : 20
                  }%`,
                }}
              />
            </div>
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#168653]/30 font-mono-num text-[11px] font-bold text-[#6ee7b7] ring-1 ring-white/15">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-white">
                  {identity}
                </p>
                <p className="font-mono-num truncate text-[9.5px] text-paper/45">
                  {role === "SUPER_ADMIN" ? "Super Admin" : "Staff Admin"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              title={signingOut ? "Signing out…" : "Sign out"}
              aria-label="Sign out"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-paper/55 transition hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Workspace Column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Slim Sticky Obsidian-Emerald Topbar */}
        <header className="erp-sidebar sticky top-0 z-30 flex h-[54px] items-center justify-between gap-2 border-b border-white/[0.09] px-3 text-paper lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin navigation menu"
              aria-expanded={drawerOpen}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-paper active:scale-95"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M4 7h16M4 12h16M4 17h11" />
              </svg>
            </button>
            <Link
              href="/admin"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#168653]/35 font-mono-num text-[10px] font-bold text-[#6ee7b7] ring-1 ring-[#34d399]/35"
            >
              DG
            </Link>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight text-white">
                {activeItem.shortLabel || activeItem.label}
              </p>
              <p className="font-mono-num flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#4ade80]">
                <RealtimeDot />
                {connected ? "LIVE · WAT" : "SYNCING"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Quick search"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-paper/85"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                aria-hidden
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
            <NotificationBell tone="inverse" historyHref="/admin/transactions" />
          </div>
        </header>

        {/* Desktop Unified Sticky Command Topbar (no double headers!) */}
        <header className="sticky top-0 z-30 hidden h-[58px] items-center justify-between gap-4 border-b border-line bg-white/85 px-6 backdrop-blur-xl lg:flex xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-ink">
              {activeItem.label}
            </h2>
            <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-green/20 bg-green/[0.07] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-green">
              <RealtimeDot />
              {connected ? "LIVE · WAT" : "CONNECTING"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-9 w-64 items-center justify-between gap-2 rounded-xl border border-line bg-[#f7f6f2] px-3 text-xs text-ink/50 transition hover:border-green/35 hover:bg-white hover:text-ink"
            >
              <span className="flex items-center gap-2 truncate">
                <svg
                  className="h-3.5 w-3.5 shrink-0 text-ink/40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <span className="truncate">Search orders, phones, rails…</span>
              </span>
              <kbd className="font-mono-num shrink-0 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold text-ink/55">
                ⌘K
              </kbd>
            </button>

            <NotificationBell historyHref="/admin/transactions" />

            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink/70 transition hover:border-danger/35 hover:text-danger disabled:opacity-50"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>

        {/* Mobile Slide-Out Navigation Drawer */}
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <button
              type="button"
              aria-label="Close navigation drawer"
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-[#041810]/60 backdrop-blur-xs"
            />
            <div className="erp-sidebar relative z-10 flex h-full w-[min(82vw,296px)] flex-col text-paper shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#168653]/40 font-mono-num text-xs font-bold text-[#6ee7b7]">
                    DG
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">DataGrid ERP</p>
                    <p className="font-mono-num text-[9px] font-bold tracking-[0.14em] text-amber">
                      {roleLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-lg text-paper/80"
                >
                  ×
                </button>
              </div>

              {renderNavList(() => setDrawerOpen(false))}

              <div className="space-y-2 border-t border-white/[0.08] p-3">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2">
                  <p className="font-mono-num text-[9px] uppercase tracking-wider text-paper/45">
                    Provider Float · {identity}
                  </p>
                  <p className="font-mono-num mt-0.5 text-sm font-semibold text-white tabular-nums">
                    {formatNaira(providerFloatNgn, { compact: true })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  disabled={signingOut}
                  className="flex h-10 w-full items-center justify-center rounded-xl bg-amber text-xs font-bold text-[#241602] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Main Workspace Canvas — generous bottom padding on mobile so floating dock never overlaps */}
        <main
          id="main"
          className="min-w-0 flex-1 pb-28 lg:pb-10"
        >
          <div className="mx-auto w-full max-w-lg px-3.5 py-4 lg:max-w-[1440px] lg:px-6 lg:py-6 xl:px-8">
            {children}
          </div>
        </main>
      </div>

      <AdminBottomTabBar />
      <AdminCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
