"use client";

import { WorkspaceTabs } from "@/components/admin/AdminSubTabs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ADMIN_NAV,
  isAdminNavActive,
  resolveActiveAdminItem,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminBottomTabBar } from "@/components/admin/AdminBottomTabBar";
import { BackButton } from "@/components/ui/BackButton";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { compactNaira } from "@/components/admin/format";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ThemeButton, ThemePicker } from "@/components/theme/ThemeControls";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { AdminProviders } from "@/components/providers/AppProviders";
import { useMobileScrollChrome } from "@/hooks/useMobileScrollChrome";
import {
  RealtimeDot,
  useRealtimeStatus,
} from "@/components/realtime/RealtimeProvider";
import { performClientLogout } from "@/lib/auth/client-logout";
import { cn } from "@/lib/cn";
import { resolveAdminLoginPath } from "@/lib/domains";

export type AdminShellTelemetry = {
  openDisputes: number;
  /** Null while no provider has told us its balance. */
  providerFloatNgn: number | null;
  healthyRails: number;
  checkedRails: number;
};

const NAV_GROUPS: readonly AdminNavItem["group"][] = [
  "CORE",
  "OPERATIONS",
  "INFRASTRUCTURE",
  "GOVERNANCE",
];

const GROUP_LABELS: Record<AdminNavItem["group"], string> = {
  CORE: "Main",
  OPERATIONS: "Operations",
  INFRASTRUCTURE: "Infrastructure",
  GOVERNANCE: "Administration",
};

const SIDEBAR_STORAGE_KEY = "dg_admin_sidebar_collapsed";
const SIDEBAR_EVENT = "dg-admin-sidebar-change";

function subscribeSidebarState(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === SIDEBAR_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function setSidebarCollapsedStorage(next: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  } catch {
    /* ignore */
  }
}

function subscribeClock(callback: () => void) {
  const timer = window.setInterval(callback, 15_000);
  return () => window.clearInterval(timer);
}

/** Lagos wall time, e.g. "14:03". */
function getClockSnapshot() {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}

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
  const drawerId = useId();
  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    () => false
  );

  const [menuOpen, setMenuOpen] = useState(false);
  // The menu never stays open over the next page.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }
  const [cmdOpen, setCmdOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const { scrolled, tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen || menuOpen || cmdOpen,
    resetKey: pathname,
  });
  const { connected } = useRealtimeStatus();
  const clock = useSyncExternalStore(subscribeClock, getClockSnapshot, () => "");
  const backHref = pathname.startsWith("/admin/transactions/")
    ? "/admin/transactions"
    : "/admin";

  const identity = name || username || phone || "Administrator";
  const initials =
    identity
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("")
      .slice(0, 2) || "DG";
  const roleLabel = role === "SUPER_ADMIN" ? "Super admin" : "Admin";
  const activeItem = resolveActiveAdminItem(pathname);

  const openDisputes = telemetry?.openDisputes ?? 0;
  const providerFloatNgn = telemetry?.providerFloatNgn ?? null;
  const healthyRails = telemetry?.healthyRails ?? 0;
  const checkedRails = telemetry?.checkedRails ?? 0;

  const toggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsedStorage(!getSidebarCollapsedSnapshot());
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Global keyboard shortcuts: ⌘K / Ctrl+K (command palette), ⌘B / Ctrl+B (toggle desktop sidebar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleDesktopSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleDesktopSidebar]);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    closeMenu();
    await performClientLogout("/api/auth/admin/logout", resolveAdminLoginPath());
  }

  const live = (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <RealtimeDot className="[&>span]:rounded-[2px] [&>span]:shadow-none" />
      {connected ? "Live" : "Connecting"}
      {clock ? <span className="num">· {clock} WAT</span> : null}
    </span>
  );

  const signOut = (compact: boolean) => (
    <button
      type="button"
      onClick={logout}
      disabled={signingOut}
      title={signingOut ? "Signing out…" : "Sign out"}
      aria-label="Sign out"
      className={cn(
        "grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-ink/72 transition-colors hover:bg-well hover:text-ink disabled:opacity-50",
        compact && "h-10"
      )}
    >
      <Icon name="logout" size={18} />
    </button>
  );

  return (
    <div className="admin-app app-canvas min-h-screen text-ink lg:flex">
      {/* ── Desktop rail: one forest tile, with words ── */}
      <aside
        className={cn(
          "on-forest sticky top-gutter z-40 ml-gutter hidden h-[calc(100dvh-2*var(--gutter))] shrink-0 flex-col rounded-[28px] bg-forest p-2 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex",
          collapsed ? "w-[76px]" : "w-[216px]"
        )}
      >
        <Link
          href="/admin"
          aria-label="DataGrid admin home"
          className={cn("flex h-14 shrink-0 items-center gap-2.5 rounded-[18px]", collapsed ? "flex-col justify-center gap-1" : "px-2.5")}
        >
          <BrandLogo alt="" className={collapsed ? "w-7" : "w-8"} />
          {collapsed ? (
            <span className="text-[11px] font-bold leading-none text-ink">Staff</span>
          ) : (
            <>
              <span className="display text-lg text-ink">DataGrid</span>
              <StaffTag />
            </>
          )}
        </Link>

        <AdminNavList
          pathname={pathname}
          compact={collapsed}
          openDisputes={openDisputes}
          healthyRails={healthyRails}
          checkedRails={checkedRails}
        />

        <div className="shrink-0 space-y-1.5 pt-1.5">
          <FloatTile
            collapsed={collapsed}
            amount={providerFloatNgn}
            healthy={healthyRails}
            enabled={checkedRails}
          />

          <div className={cn("flex items-center", collapsed ? "flex-col gap-1" : "gap-2 pl-1")}>
            <span
              title={collapsed ? `${identity} · ${roleLabel}` : undefined}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-well-2 text-xs font-bold text-ink"
            >
              {initials}
            </span>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight text-ink">{identity}</p>
                <p className="truncate text-xs text-ink/65">{roleLabel}</p>
              </div>
            ) : null}
            {signOut(true)}
          </div>
        </div>
      </aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "sticky top-0 z-30 bg-canvas pt-[env(safe-area-inset-top,0px)] transition-[translate] duration-200 ease-out focus-within:translate-y-0 motion-reduce:transition-none lg:hidden",
            tucked && !bellOpen && "-translate-y-full"
          )}
          data-scrolled={scrolled || undefined}
        >
          <div className="mx-auto flex h-16 w-full max-w-lg items-center gap-2 px-3 sm:max-w-2xl md:max-w-4xl">
            {pathname !== "/admin" ? (
              <BackButton
                variant="floating"
                condensed
                fallbackHref={backHref}
                label="Back"
                ariaLabel="Go back to previous admin page"
                className="rounded-control! border-transparent! shadow-none!"
              />
            ) : (
              <Link href="/admin" aria-label="DataGrid admin home" className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-card">
                <BrandLogo alt="" className="w-7" />
              </Link>
            )}
            <div className="min-w-0 flex-1">
              <p className="display truncate text-[19px] leading-6! text-ink">
                {activeItem.shortLabel || activeItem.label}
              </p>
              <p className="flex items-center gap-1.5 text-[11px] text-ink/65">
                <StaffTag />
                {live}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Quick search"
              className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-card text-ink"
            >
              <Icon name="search" size={19} />
            </button>
            <NotificationBell
              tone="floating"
              historyHref="/admin/transactions"
              onOpenChange={setBellOpen}
            />
          </div>
        </header>

        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 bg-canvas px-gutter lg:flex">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              title={collapsed ? "Open sidebar (⌘B)" : "Close sidebar (⌘B)"}
              className="pressable grid h-11 w-11 shrink-0 place-items-center rounded-control bg-card text-ink hover:bg-well-2"
            >
              <Icon name="menu" size={18} />
            </button>
            {pathname !== "/admin" && (
              <BackButton
                variant="floating"
                condensed
                fallbackHref={backHref}
                label="Back"
                ariaLabel="Go back to previous admin page"
                className="rounded-control! border-transparent! shadow-none!"
              />
            )}
            <p className="display truncate text-2xl leading-tight! text-ink">{activeItem.label}</p>
            <p className="hidden pt-1 text-xs text-ink/65 xl:block">{live}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Search orders or phones (Ctrl or Command K)"
              className="flex h-11 items-center gap-2.5 rounded-control bg-card px-3.5 text-sm text-ink/65 transition-colors hover:bg-well-2 hover:text-ink xl:w-72"
            >
              <Icon name="search" size={18} />
              <span className="hidden min-w-0 flex-1 truncate text-left xl:block">Search orders or phones</span>
              <kbd className="num shrink-0 rounded-md bg-well px-1.5 py-0.5 font-sans text-[11px] font-semibold">⌘K</kbd>
            </button>
            <ThemeButton className="h-11 w-11 bg-card text-ink hover:bg-well-2" />
            <NotificationBell historyHref="/admin/transactions" />
          </div>
        </header>

        <Sheet open={menuOpen} onClose={closeMenu} title="Staff menu">
          <div id={drawerId} className="space-y-3">
            <AdminMenuGrid pathname={pathname} onSelect={closeMenu} openDisputes={openDisputes} healthyRails={healthyRails} checkedRails={checkedRails} />
            <FloatTile
              amount={providerFloatNgn}
              healthy={healthyRails}
              enabled={checkedRails}
              onSelect={closeMenu}
            />
            <ThemePicker className="flex" />
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-[13px] text-ink/65">
                <span className="font-semibold text-ink">{identity}</span> · {roleLabel}
              </p>
              <button
                type="button"
                onClick={logout}
                disabled={signingOut}
                className="pressable flex h-11 shrink-0 items-center justify-center gap-2 rounded-control bg-well px-4 text-[13px] font-semibold text-ink disabled:opacity-50"
              >
                <Icon name="logout" size={16} />
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        </Sheet>

        <main id="main" className="pb-tabbar min-w-0 flex-1">
          <div className="mx-auto w-full max-w-lg px-3 pb-3 pt-1 sm:max-w-2xl md:max-w-4xl lg:max-w-[1600px] lg:px-gutter lg:pt-0">
            <WorkspaceTabs className="mb-gutter" />
            {children}
          </div>
        </main>
      </div>

      <AdminBottomTabBar
        menuOpen={menuOpen}
        drawerId={drawerId}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <AdminCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}

function StaffTag() {
  return (
    <span className="rounded-[6px] bg-forest px-1.5 py-0.5 text-[11px] font-bold leading-4 text-white [.on-forest_&]:bg-white/16">
      Staff
    </span>
  );
}

/** Quiet provider balance readout; links to the providers page. */
function FloatTile({
  collapsed = false,
  amount,
  healthy,
  enabled,
  onSelect,
}: {
  collapsed?: boolean;
  amount: number | null;
  healthy: number;
  enabled: number;
  onSelect?: () => void;
}) {
  const dot = enabled === 0 ? "bg-moss" : healthy >= enabled ? "bg-success-bright" : "bg-warning";
  const health = enabled > 0 ? `${healthy} of ${enabled} healthy` : "Not checked yet";
  const value = amount === null ? "—" : compactNaira(amount);

  if (collapsed) {
    return (
      <Link
        href="/admin/providers"
        title={`Provider balance ${value} · ${health}`}
        aria-label={`Provider balance ${value}, ${health}`}
        className="relative mx-auto grid h-10 w-11 place-items-center rounded-[14px] bg-well text-ink hover:bg-well-2"
      >
        <Icon name="server" size={17} />
        <span className={cn("absolute right-1 top-1 h-2 w-2 rounded-[2px]", dot)} />
      </Link>
    );
  }

  return (
    <Link
      href="/admin/providers"
      onClick={onSelect}
      className="block rounded-[18px] bg-well px-3 py-2 hover:bg-well-2"
    >
      <span className="block text-xs text-ink/65">Provider balance</span>
      <span className="num block text-lg font-bold leading-6 text-ink">{value}</span>
      <span className="flex items-center gap-1.5 text-xs text-ink/72">
        <span className={cn("h-2 w-2 shrink-0 rounded-[2px]", dot)} />
        {health}
      </span>
    </Link>
  );
}

type Counts = { openDisputes: number; healthyRails: number; checkedRails: number };

function NavCount({
  item,
  openDisputes,
  healthyRails,
  checkedRails,
}: Counts & { item: AdminNavItem }) {
  if (item.badgeKey === "disputes" && openDisputes > 0) {
    return (
      <span className="num shrink-0 rounded-[7px] bg-warning-soft px-1.5 py-0.5 text-[11px] font-bold text-warning">
        {openDisputes}
        <span className="sr-only"> open</span>
      </span>
    );
  }
  if (item.badgeKey === "rails" && checkedRails > 0) {
    return (
      <span
        className={cn(
          "num shrink-0 text-[11px] font-semibold",
          healthyRails < checkedRails ? "text-warning" : "text-ink/65"
        )}
      >
        {healthyRails}/{checkedRails}
        <span className="sr-only"> healthy</span>
      </span>
    );
  }
  return null;
}

function AdminNavList({
  pathname,
  compact = false,
  ...counts
}: Counts & { pathname: string; compact?: boolean }) {
  return (
    <nav aria-label="Admin navigation" className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
      <div
        className="slide-nav"
        style={{ "--slide-bg": "rgb(255 255 255 / 0.14)", "--slide-radius": "14px" } as React.CSSProperties}
      >
        {NAV_GROUPS.map((group, groupIdx) => (
          <div key={group} className={groupIdx > 0 ? "mt-2" : "mt-1"}>
            {compact ? (
              groupIdx > 0 ? <div className="mx-3 mb-2 h-px bg-line" aria-hidden /> : null
            ) : (
              <p className="px-2.5 py-1 text-xs text-ink/65">{GROUP_LABELS[group]}</p>
            )}
            <ul className="space-y-0.5">
              {ADMIN_NAV.filter((i) => i.group === group).map((item) => {
                const active = isAdminNavActive(pathname, item);
                const disputes = item.badgeKey === "disputes" && counts.openDisputes > 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={compact ? item.label : undefined}
                      aria-label={compact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-10 items-center rounded-[14px] text-[13px] font-semibold leading-tight transition-colors [@media(max-height:700px)]:min-h-9",
                        compact ? "mx-auto w-11 justify-center" : "gap-2.5 px-2.5 py-1",
                        active ? "bg-white/14 text-white" : "text-white/76 hover:bg-white/8 hover:text-white"
                      )}
                    >
                      <AdminIcon name={item.icon} lit={active} />
                      {!compact ? <span className="min-w-0 flex-1">{item.label}</span> : null}
                      {!compact ? <NavCount item={item} {...counts} /> : null}
                      {compact && disputes ? (
                        <span
                          className="absolute right-1 top-1 h-2 w-2 rounded-[2px] bg-warning"
                          aria-label={`${counts.openDisputes} open disputes`}
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}

/** The phone menu: every page as a tile, two across. */
function AdminMenuGrid({
  pathname,
  onSelect,
  ...counts
}: Counts & { pathname: string; onSelect: () => void }) {
  return (
    <nav aria-label="Admin navigation">
      <ul className="grid grid-cols-2 gap-1.5">
        {ADMIN_NAV.map((item) => {
          const active = isAdminNavActive(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onSelect}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full min-h-14 items-center gap-2.5 rounded-[18px] px-3 py-2 text-[13px] font-semibold leading-tight",
                  active ? "on-forest bg-forest text-white" : "bg-well text-ink"
                )}
              >
                <AdminIcon name={item.icon} lit={active} cut={active ? "var(--forest)" : "var(--well)"} />
                <span className="min-w-0 flex-1">{item.label}</span>
                <NavCount item={item} {...counts} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
