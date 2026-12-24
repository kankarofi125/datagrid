"use client";

import { WorkspaceTabs } from "@/components/admin/AdminSubTabs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { motion, useReducedMotion } from "framer-motion";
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
  const reduced = useReducedMotion();
  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    () => false
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const { scrolled, tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen || drawerOpen || cmdOpen,
    resetKey: pathname,
  });
  const { connected } = useRealtimeStatus();
  const clock = useSyncExternalStore(subscribeClock, getClockSnapshot, () => "");
  const backHref = pathname.startsWith("/admin/transactions/")
    ? "/admin/transactions"
    : "/admin";

  const drawerRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const prevPathRef = useRef(pathname);

  const identity = name || username || phone || "Administrator";
  const initials =
    identity
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("")
      .slice(0, 2) || "IP";
  const roleLabel = role === "SUPER_ADMIN" ? "Super admin" : "Admin";
  const activeItem = resolveActiveAdminItem(pathname);

  const openDisputes = telemetry?.openDisputes ?? 0;
  const providerFloatNgn = telemetry?.providerFloatNgn ?? 0;
  const healthyRails = telemetry?.healthyRails ?? 0;
  const enabledRails = telemetry?.enabledRails ?? 0;

  const toggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsedStorage(!getSidebarCollapsedSnapshot());
  }, []);

  const openMobileDrawer = useCallback(async () => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !scroller || !sheet) return;

    if (!drawer.open) {
      drawer.showModal();
    }

    const supportsInitialTarget =
      typeof CSS !== "undefined" &&
      CSS.supports?.("scroll-initial-target", "nearest");

    if (!supportsInitialTarget) {
      scroller.scrollTo({ left: sheet.offsetWidth, behavior: "instant" });
    }
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    scroller.scrollTo({ left: 0, behavior: reduced ? "instant" : "auto" });
    setDrawerOpen(true);
  }, [reduced]);

  const closeMobileDrawerImmediate = useCallback(() => {
    const drawer = drawerRef.current;
    if (drawer?.open) {
      drawer.close();
    }
    setDrawerOpen(false);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !drawer.open) return;

    if (!scroller || !sheet || reduced) {
      drawer.close();
      setDrawerOpen(false);
      return;
    }

    scroller.scrollTo({ left: sheet.offsetWidth, behavior: "auto" });
  }, [reduced]);

  // Safety guard: immediately close admin drawer on route transitions so top-layer never lingers.
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    if (drawerRef.current?.open) {
      drawerRef.current.close();
    }
  }, [pathname]);

  // Wire IntersectionObserver, backdrop scroll fallback, Escape & outside click on mobile <dialog> drawer
  useEffect(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !scroller || !sheet) return;

    const supportsScrollTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports?.("animation-timeline", "scroll()");

    const onScroll = () => {
      if (supportsScrollTimeline) return;
      const w = sheet.offsetWidth || 1;
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / w));
      drawer.style.setProperty("--drawer-backdrop", ratio.toFixed(3));
    };

    if (!supportsScrollTimeline) {
      scroller.addEventListener("scroll", onScroll, { passive: true });
    }

    const visibleThreshold = 1 / Math.max(320, window.innerWidth);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry || !drawer.open) return;
        if (entry.intersectionRatio < visibleThreshold) {
          drawer.close();
          setDrawerOpen(false);
        } else if (entry.intersectionRatio >= 0.99) {
          setDrawerOpen(true);
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.99] }
    );
    observer.observe(sheet);

    const onCancel = (e: Event) => {
      if (e.cancelable) {
        e.preventDefault();
        closeMobileDrawer();
      }
    };

    const onDialogClick = (e: MouseEvent) => {
      if (!sheet.contains(e.target as Node)) {
        closeMobileDrawer();
      }
    };

    const onClose = () => {
      setDrawerOpen(false);
    };

    drawer.addEventListener("cancel", onCancel);
    drawer.addEventListener("click", onDialogClick);
    drawer.addEventListener("close", onClose);

    return () => {
      observer.disconnect();
      if (!supportsScrollTimeline) {
        scroller.removeEventListener("scroll", onScroll);
      }
      drawer.removeEventListener("cancel", onCancel);
      drawer.removeEventListener("click", onDialogClick);
      drawer.removeEventListener("close", onClose);
    };
  }, [closeMobileDrawer]);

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
    closeMobileDrawer();
    await performClientLogout("/api/auth/admin/logout", resolveAdminLoginPath());
  }

  return (
    <div className="admin-app app-canvas min-h-screen text-ink lg:flex">
      {/* ── Desktop collapsible sidebar ── */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 256 }}
        transition={
          reduced
            ? { duration: 0.05 }
            : { duration: 0.24, ease: [0.16, 1, 0.3, 1] }
        }
        className="app-sidebar relative z-40 hidden shrink-0 flex-col lg:sticky lg:top-0 lg:flex lg:h-screen"
      >
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar (⌘B)" : "Collapse sidebar (⌘B)"}
          className="pressable absolute -right-3.5 top-[18px] z-10 grid h-7 w-7 place-items-center rounded-full border border-line-strong bg-card text-ink/60 shadow-soft hover:text-brand"
        >
          <Icon name={collapsed ? "chevron-right" : "chevron-left"} size={14} />
        </button>

        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-line",
            collapsed ? "justify-center px-2" : "px-5"
          )}
        >
          <Link href="/admin" aria-label="DataGrid admin home" className="flex items-center gap-2.5">
            {collapsed ? (
              <BrandLogo variant="mark" priority alt="" className="w-9" />
            ) : (
              <>
                <BrandLogo variant="lockup" priority alt="" />
                <AdminTag />
              </>
            )}
          </Link>
        </div>

        <AdminNavList
          pathname={pathname}
          compact={collapsed}
          layoutScope="admin-desktop-nav-active"
          reduced={Boolean(reduced)}
          openDisputes={openDisputes}
          healthyRails={healthyRails}
          enabledRails={enabledRails}
        />

        <div className={cn("shrink-0 space-y-2 border-t border-line", collapsed ? "p-2.5" : "p-3")}>
          <FloatTile
            collapsed={collapsed}
            amount={providerFloatNgn}
            healthy={healthyRails}
            enabled={enabledRails}
          />

          <div className={cn("flex items-center", collapsed ? "flex-col gap-2 py-1" : "gap-2.5 px-1 py-1")}>
            <span
              title={collapsed ? `${identity} · ${roleLabel}` : undefined}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy text-xs font-semibold text-white"
            >
              {initials}
            </span>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink">{identity}</p>
                <p className="truncate text-xs text-ink/60">{roleLabel}</p>
              </div>
            ) : null}
            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              title={signingOut ? "Signing out…" : "Sign out"}
              aria-label="Sign out"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink/60 transition hover:bg-well hover:text-danger disabled:opacity-40"
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </motion.aside>

      {/* ── Main column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "sticky top-0 z-30 border-b bg-canvas/88 backdrop-blur-xl transition-[transform,opacity,border-color] duration-300 motion-reduce:transition-none lg:hidden",
            "focus-within:translate-y-0 focus-within:opacity-100",
            scrolled ? "border-line" : "border-transparent",
            tucked && "pointer-events-none -translate-y-full opacity-0"
          )}
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <div className="mx-auto flex h-16 w-full max-w-lg items-center justify-between gap-2 px-3.5 sm:max-w-2xl sm:px-5 md:max-w-4xl">
            <div className="flex min-w-0 items-center gap-2.5">
              {pathname !== "/admin" ? (
                <BackButton
                  variant="floating"
                  condensed
                  fallbackHref={backHref}
                  label="Back"
                  ariaLabel="Go back to previous admin page"
                />
              ) : (
                <Link href="/admin" aria-label="DataGrid admin home" className="grid h-11 w-11 shrink-0 place-items-center">
                  <BrandLogo variant="mark" priority alt="" className="w-9" />
                </Link>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-semibold leading-tight tracking-[-0.015em] text-ink">
                  {activeItem.shortLabel || activeItem.label}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink/60">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <RealtimeDot />
              {connected ? "Live" : "Connecting"}
              {clock ? <span className="num">· {clock} WAT</span> : null}
            </span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="Quick search"
                className="pressable grid h-11 w-11 place-items-center rounded-full border border-line bg-card text-ink shadow-soft"
              >
                <Icon name="search" size={19} />
              </button>
              <NotificationBell
                tone="floating"
                historyHref="/admin/transactions"
                onOpenChange={setBellOpen}
              />
            </div>
          </div>
        </header>

        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-4 border-b border-line bg-card/90 px-6 backdrop-blur-xl lg:flex xl:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              title={collapsed ? "Open sidebar (⌘B)" : "Close sidebar (⌘B)"}
              className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink/60 hover:bg-well hover:text-ink"
            >
              <Icon name="menu" size={18} />
            </button>
            {pathname !== "/admin" && (
              <BackButton
                fallbackHref={backHref}
                label="Back"
                ariaLabel="Go back to previous admin page"
              />
            )}
            <h2 className="truncate text-lg font-semibold tracking-[-0.015em] text-ink">
              {activeItem.label}
            </h2>
            <p className="hidden items-center text-xs text-ink/60 xl:flex">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <RealtimeDot />
              {connected ? "Live" : "Connecting"}
              {clock ? <span className="num">· {clock} WAT</span> : null}
            </span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-10 w-56 items-center justify-between gap-2 rounded-control border border-line bg-well px-3 text-[13px] text-ink/60 transition hover:border-line-strong hover:bg-card hover:text-ink xl:w-72"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="search" size={16} className="shrink-0" />
                <span className="truncate">Search orders or phones</span>
              </span>
              <kbd className="num shrink-0 rounded-md border border-line bg-card px-1.5 py-0.5 text-[11px] font-semibold">
                ⌘K
              </kbd>
            </button>

            <ThemeButton className="h-10 w-10 border border-line text-ink/70 hover:bg-well hover:text-ink" />
            <NotificationBell historyHref="/admin/transactions" />

            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              className="pressable inline-flex h-10 items-center gap-1.5 rounded-control border border-line bg-card px-3 text-[13px] font-semibold text-ink/72 transition hover:border-danger/45 hover:text-danger disabled:opacity-50"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>

        {/* Native Top-Layer Swipeable Mobile Navigation Drawer */}
        <dialog
          id={drawerId}
          ref={drawerRef}
          aria-label="Admin navigation drawer"
          className="admin-drawer lg:hidden"
        >
          <div ref={scrollerRef} className="admin-drawer-scroller">
            <aside
              ref={sheetRef}
              className="admin-drawer-sheet erp-sidebar flex flex-col text-ink shadow-lift"
              style={{
                paddingTop: "env(safe-area-inset-top, 0px)",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              }}
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
                <div className="flex items-center gap-2.5">
                  <BrandLogo variant="lockup" alt="" />
                  <AdminTag />
                </div>
                <button
                  type="button"
                  onClick={closeMobileDrawer}
                  aria-label="Close menu"
                  autoFocus
                  className="pressable grid h-11 w-11 place-items-center rounded-control bg-well text-ink"
                >
                  <Icon name="x" size={18} />
                </button>
              </div>

              <AdminNavList
                pathname={pathname}
                compact={false}
                onSelect={closeMobileDrawerImmediate}
                layoutScope="admin-mobile-nav-active"
                reduced={Boolean(reduced)}
                openDisputes={openDisputes}
                healthyRails={healthyRails}
                enabledRails={enabledRails}
              />

              <div className="shrink-0 space-y-2 border-t border-line p-3">
                <FloatTile
                  amount={providerFloatNgn}
                  healthy={healthyRails}
                  enabled={enabledRails}
                  onSelect={closeMobileDrawerImmediate}
                />
                <ThemePicker className="flex" />
                <p className="truncate px-1 text-xs text-ink/60">
                  Signed in as {identity} · {roleLabel}
                </p>
                <button
                  type="button"
                  onClick={logout}
                  disabled={signingOut}
                  className="pressable flex h-11 w-full items-center justify-center gap-2 rounded-control border border-line-strong bg-card text-[13px] font-semibold text-ink disabled:opacity-50"
                >
                  <Icon name="logout" size={16} />
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </aside>
          </div>
        </dialog>

        <main id="main" className="pb-tabbar min-w-0 flex-1">
          <div className="mx-auto w-full max-w-lg px-3.5 py-4 sm:max-w-2xl sm:px-5 md:max-w-4xl lg:max-w-[1440px] lg:px-6 lg:pb-10 lg:pt-6 xl:px-8">
            <WorkspaceTabs className="mb-4" />
            {children}
          </div>
        </main>
      </div>

      <AdminBottomTabBar
        menuOpen={drawerOpen}
        drawerId={drawerId}
        onOpenMenu={() => void openMobileDrawer()}
      />
      <AdminCommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}

function AdminTag() {
  return (
    <span className="rounded-md bg-navy px-1.5 py-0.5 text-[11px] font-semibold text-white">
      Admin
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
  amount: number;
  healthy: number;
  enabled: number;
  onSelect?: () => void;
}) {
  const dot = enabled === 0 ? "bg-steel-light" : healthy >= enabled ? "bg-success" : "bg-warning";
  const health = enabled > 0 ? `${healthy} of ${enabled} healthy` : "No health data yet";
  const value = compactNaira(amount);

  if (collapsed) {
    return (
      <Link
        href="/admin/providers"
        title={`Provider balance ${value} · ${health}`}
        aria-label={`Provider balance ${value}, ${health}`}
        className="relative mx-auto grid h-10 w-10 place-items-center rounded-control bg-well text-ink hover:bg-info-soft"
      >
        <Icon name="server" size={17} />
        <span className={cn("absolute right-1 top-1 h-2 w-2 rounded-full ring-2 ring-well", dot)} />
      </Link>
    );
  }

  return (
    <Link
      href="/admin/providers"
      onClick={onSelect}
      className="block rounded-control bg-well px-3 py-2.5 hover:bg-info-soft"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink/60">Provider balance</span>
        <span className="num text-sm font-semibold text-ink">{value}</span>
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-xs text-ink/72">
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot)} />
        {health}
      </span>
    </Link>
  );
}

function AdminNavList({
  pathname,
  compact = false,
  onSelect,
  layoutScope,
  reduced,
  openDisputes,
  healthyRails,
  enabledRails,
}: {
  pathname: string;
  compact?: boolean;
  onSelect?: () => void;
  layoutScope: string;
  reduced: boolean;
  openDisputes: number;
  healthyRails: number;
  enabledRails: number;
}) {
  return (
    <nav
      aria-label="Admin navigation"
      className={cn(
        "no-scrollbar flex-1 overflow-x-hidden overflow-y-auto py-3",
        compact ? "space-y-2 px-2" : "space-y-4 px-3"
      )}
    >
      {NAV_GROUPS.map((group, groupIdx) => {
        const groupItems = ADMIN_NAV.filter((i) => i.group === group);
        return (
          <div key={group}>
            {compact ? (
              groupIdx > 0 ? (
                <div className="mx-3 mb-2 h-px bg-line" aria-hidden />
              ) : null
            ) : (
              <p className="eyebrow mb-1 px-3">{GROUP_LABELS[group]}</p>
            )}

            <ul className="space-y-0.5">
              {groupItems.map((item) => {
                const active = isAdminNavActive(pathname, item);
                const disputes = item.badgeKey === "disputes" && openDisputes > 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onSelect}
                      title={compact ? item.label : undefined}
                      aria-label={compact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex items-center rounded-control text-[13px] transition-colors",
                        compact ? "mx-auto h-10 w-10 justify-center" : "min-h-11 gap-2.5 px-3 lg:min-h-9",
                        active
                          ? "font-semibold text-brand-hover"
                          : "font-medium text-ink/72 hover:bg-well hover:text-ink"
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId={layoutScope}
                          transition={
                            reduced
                              ? { duration: 0.05 }
                              : { type: "spring", stiffness: 420, damping: 34 }
                          }
                          className="absolute inset-0 rounded-control bg-brand-soft"
                          aria-hidden
                        />
                      ) : null}
                      <AdminIcon
                        name={item.icon}
                        className={cn("relative h-[18px] w-[18px] shrink-0", active && "text-brand")}
                      />
                      {!compact ? <span className="relative min-w-0 flex-1 truncate">{item.label}</span> : null}

                      {compact && disputes ? (
                        <span
                          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-warning ring-2 ring-card"
                          aria-label={`${openDisputes} open disputes`}
                        />
                      ) : null}
                      {!compact && disputes ? (
                        <span className="num relative shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">
                          {openDisputes}
                          <span className="sr-only"> open</span>
                        </span>
                      ) : null}
                      {!compact && item.badgeKey === "rails" && enabledRails > 0 ? (
                        <span className="num relative shrink-0 text-[11px] font-medium text-ink/60">
                          {healthyRails}/{enabledRails}
                          <span className="sr-only"> healthy</span>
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
