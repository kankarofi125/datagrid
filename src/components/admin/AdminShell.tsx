"use client";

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
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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
import { BrandLogo } from "@/components/brand/BrandLogo";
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

  const { scrolled, condensed, tucked } = useMobileScrollChrome({
    floatThreshold: 14,
    tuckThreshold: 380,
    forceVisible: bellOpen || drawerOpen || cmdOpen,
    resetKey: pathname,
  });
  const adminPillSurface = scrolled
    ? "floating-glass-pill-elevated"
    : "floating-glass-pill";
  const { connected } = useRealtimeStatus();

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
      .slice(0, 2) || "DG";
  const roleLabel = role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN";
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
      {/* ── Desktop Collapsible Executive Sidebar ── */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 252 }}
        transition={
          reduced
            ? { duration: 0.05 }
            : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
        }
        className="app-sidebar relative hidden shrink-0 flex-col border-r border-white/[0.08] text-paper lg:sticky lg:top-0 lg:flex lg:h-screen"
      >
        {/* Edge Collapse / Expand Toggle Button */}
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar (⌘B)" : "Collapse sidebar (⌘B)"}
          className="pressable absolute -right-3.5 top-5 z-30 grid h-7 w-7 place-items-center rounded-full border border-ink/15 bg-white text-ink/70 shadow-[0_6px_16px_-6px_rgba(4,24,16,0.35)] transition hover:border-green/40 hover:text-green"
        >
          <svg
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-200",
              collapsed && "rotate-180"
            )}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        {/* Brand header */}
        <div
          className={cn(
            "flex items-center border-b border-white/[0.07] py-4 transition-all",
            collapsed ? "justify-center px-2" : "gap-2.5 px-4"
          )}
        >
          <Link
            href="/admin"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-white/14 bg-white/[0.07] p-1 shadow-[0_8px_18px_-10px_rgba(0,0,0,0.65)] transition hover:border-white/25 hover:bg-white/[0.11]"
            aria-label="DataGrid ERP home"
          >
            <BrandLogo variant="mark" tone="inverse" priority alt="" className="w-full" />
          </Link>
          <AnimatePresence initial={false}>
            {!collapsed ? (
              <motion.div
                key="brand-text"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={{ duration: reduced ? 0.05 : 0.18 }}
                className="min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-bold tracking-[-0.02em] text-white">
                    DataGrid
                  </span>
                  <span className="font-mono-num rounded bg-white/[0.09] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-paper/70">
                    ERP
                  </span>
                </div>
                <span className="font-mono-num block truncate text-[9.5px] text-paper/45">
                  admin.datagrid-ng.com
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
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

        {/* Pinned Provider Float readout + Staff Profile */}
        <div
          className={cn(
            "space-y-2.5 border-t border-white/[0.08]",
            collapsed ? "p-2.5" : "p-3"
          )}
        >
          {collapsed ? (
            <Link
              href="/admin/providers"
              title={`Provider Float: ${formatNaira(providerFloatNgn, { compact: true })} (${healthyRails}/${enabledRails} live)`}
              aria-label={`Provider Float ${formatNaira(providerFloatNgn, { compact: true })}`}
              className="mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] transition hover:border-white/[0.2] hover:bg-white/[0.09]"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  healthyRails > 0 ? "bg-[#34d399]" : "bg-amber"
                )}
              />
              <span className="font-mono-num mt-0.5 text-[8.5px] font-semibold text-white/80">
                {healthyRails}/{enabledRails}
              </span>
            </Link>
          ) : (
            <Link
              href="/admin/providers"
              className="block rounded-xl border border-white/[0.08] bg-white/[0.045] px-3 py-2.5 transition hover:border-white/[0.16] hover:bg-white/[0.075]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.12em] text-paper/45">
                  Provider Float
                </span>
                <span className="font-mono-num text-[9.5px] font-semibold text-[#4ade80]">
                  {enabledRails > 0
                    ? `${healthyRails}/${enabledRails} live`
                    : "Rails"}
                </span>
              </div>
              <p className="font-mono-num mt-1 text-[14px] font-semibold text-white tabular-nums">
                {formatNaira(providerFloatNgn, { compact: true })}
              </p>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#168653] to-[#34d399] transition-all duration-300"
                  style={{
                    width: `${
                      enabledRails > 0
                        ? Math.max(
                            12,
                            Math.round((healthyRails / enabledRails) * 100)
                          )
                        : 20
                    }%`,
                  }}
                />
              </div>
            </Link>
          )}

          <div
            className={cn(
              "flex items-center rounded-xl",
              collapsed
                ? "flex-col gap-2 py-1"
                : "justify-between gap-2 px-1.5 py-1"
            )}
          >
            <div
              className={cn(
                "flex min-w-0 items-center",
                collapsed ? "justify-center" : "gap-2.5"
              )}
              title={collapsed ? `${identity} · ${roleLabel}` : undefined}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#168653]/30 font-mono-num text-[11px] font-bold text-[#6ee7b7] ring-1 ring-white/15">
                {initials}
              </span>
              {!collapsed ? (
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-white">
                    {identity}
                  </p>
                  <p className="font-mono-num truncate text-[9.5px] text-paper/45">
                    {role === "SUPER_ADMIN" ? "Super Admin" : "Staff Admin"}
                  </p>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              title={signingOut ? "Signing out…" : "Sign out"}
              aria-label="Sign out"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-paper/55 transition hover:bg-white/[0.09] hover:text-white disabled:opacity-40"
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
      </motion.aside>

      {/* ── Main Workspace Column ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Isolated Floating Liquid-Glass Header Pills (Desktop lg:flex untouched) */}
        <header
          className="pointer-events-none sticky top-0 z-30 pb-1.5 lg:hidden"
          style={{ paddingTop: "max(10px, env(safe-area-inset-top, 10px))" }}
        >
          <div
            className={cn(
              "mx-auto flex h-[44px] w-full max-w-lg items-center justify-between gap-2 px-3.5 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] sm:max-w-2xl sm:px-5 md:max-w-4xl",
              "motion-reduce:transition-none",
              "focus-within:translate-y-0 focus-within:opacity-100",
              tucked && "-translate-y-[calc(100%+24px)] opacity-0"
            )}
          >
            {/* Left Isolated Brand + Section Pill (with circular Back button on sub-pages) */}
            <div className="flex min-w-0 items-center gap-1.5">
              {pathname !== "/admin" && (
                <BackButton
                  variant="floating"
                  condensed
                  fallbackHref={
                    pathname.startsWith("/admin/transactions/")
                      ? "/admin/transactions"
                      : "/admin"
                  }
                  label="Back"
                  ariaLabel="Go back to previous admin page"
                  className={adminPillSurface}
                />
              )}
              <Link
                href="/admin"
                aria-label={`${activeItem.shortLabel || activeItem.label} — DataGrid ERP home`}
                className={cn(
                  "pressable pointer-events-auto inline-flex h-10 min-w-0 items-center rounded-full transition-[padding,box-shadow,background-color] duration-250 ease-out",
                  adminPillSurface,
                  condensed
                    ? "gap-1.5 pl-1.5 pr-2.5"
                    : "max-w-[52vw] gap-2 pl-1.5 pr-3.5"
                )}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white p-0.5 shadow-[0_1px_4px_-1px_rgba(6,28,20,0.16)]">
                  <BrandLogo variant="mark" tone="default" priority alt="" className="w-full" />
                </span>
                {condensed ? (
                  <RealtimeDot />
                ) : (
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold leading-tight tracking-[-0.02em] text-ink">
                      {activeItem.shortLabel || activeItem.label}
                    </p>
                    <p className="font-mono-num flex items-center gap-1 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-green">
                      <RealtimeDot />
                      {connected ? "ERP LIVE" : "SYNCING"}
                    </p>
                  </div>
                )}
              </Link>
            </div>

            {/* Right Isolated Floating Action Orbs */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label="Quick search"
                className={cn(
                  "pressable pointer-events-auto grid h-10 w-10 place-items-center rounded-full text-ink/75 transition hover:text-green active:scale-95",
                  adminPillSurface
                )}
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </button>
              <div className="pointer-events-auto">
                <NotificationBell
                  tone="floating"
                  historyHref="/admin/transactions"
                  onOpenChange={setBellOpen}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Desktop Unified Frosted Alabaster Command Topbar */}
        <header className="sticky top-0 z-30 hidden h-[60px] items-center justify-between gap-4 border-b border-ink/[0.075] bg-white/84 px-6 backdrop-blur-xl lg:flex xl:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              title={collapsed ? "Open sidebar (⌘B)" : "Close sidebar (⌘B)"}
              className="pressable grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-ink/[0.09] bg-[#f5f4ef] text-ink/65 transition hover:border-green/35 hover:bg-white hover:text-green"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <rect x="3" y="4" width="18" height="16" rx="2.5" />
                <path d="M9 4v16" />
              </svg>
            </button>
            {pathname !== "/admin" && (
              <BackButton
                fallbackHref={
                  pathname.startsWith("/admin/transactions/")
                    ? "/admin/transactions"
                    : "/admin"
                }
                label="Back"
                ariaLabel="Go back to previous admin page"
              />
            )}
            <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-ink">
              {activeItem.label}
            </h2>
            <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-green/20 bg-green/[0.08] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-green">
              <RealtimeDot />
              {connected ? "LIVE · WAT" : "CONNECTING"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-9 w-64 items-center justify-between gap-2 rounded-xl border border-ink/[0.09] bg-[#f5f4ef] px-3 text-xs text-ink/50 transition hover:border-green/35 hover:bg-white hover:text-ink"
            >
              <span className="flex items-center gap-2 truncate">
                <svg
                  className="h-3.5 w-3.5 shrink-0 text-ink/40"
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
                <span className="truncate">Search orders, phones, rails…</span>
              </span>
              <kbd className="font-mono-num shrink-0 rounded-md border border-ink/10 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-ink/55">
                ⌘K
              </kbd>
            </button>

            <NotificationBell historyHref="/admin/transactions" />

            <button
              type="button"
              onClick={logout}
              disabled={signingOut}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-ink/[0.09] bg-white px-3 text-xs font-semibold text-ink/70 transition hover:border-danger/35 hover:text-danger disabled:opacity-50"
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
              className="admin-drawer-sheet erp-sidebar flex flex-col border-r border-white/[0.1] text-paper shadow-2xl"
              style={{
                paddingTop: "env(safe-area-inset-top, 0px)",
                paddingBottom: "env(safe-area-inset-bottom, 0px)",
              }}
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-white/14 bg-white/[0.07] p-1">
                    <BrandLogo variant="mark" tone="inverse" alt="" className="w-full" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      DataGrid ERP
                    </p>
                    <p className="font-mono-num text-[9px] font-bold tracking-[0.14em] text-amber">
                      {roleLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeMobileDrawer}
                  aria-label="Close menu"
                  autoFocus
                  className="pressable flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-lg text-paper/85 transition hover:bg-white/[0.14] hover:text-white"
                >
                  ×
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

              <div className="space-y-2 border-t border-white/[0.08] p-3">
                <Link
                  href="/admin/providers"
                  onClick={closeMobileDrawerImmediate}
                  className="block rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5 transition hover:bg-white/[0.08]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono-num text-[9px] uppercase tracking-wider text-paper/48">
                      Provider Float · {identity}
                    </p>
                    <span className="font-mono-num text-[9px] font-semibold text-[#4ade80]">
                      {healthyRails}/{enabledRails}
                    </span>
                  </div>
                  <p className="font-mono-num mt-0.5 text-sm font-semibold text-white tabular-nums">
                    {formatNaira(providerFloatNgn, { compact: true })}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  disabled={signingOut}
                  className="pressable flex h-10 w-full items-center justify-center rounded-xl bg-amber text-xs font-bold text-[#241602] transition disabled:opacity-50"
                >
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </aside>
          </div>
        </dialog>

        {/* Main Workspace Canvas — generous bottom padding on mobile so floating dock never overlaps */}
        <main id="main" className="min-w-0 flex-1 pb-28 lg:pb-10">
          <div className="mx-auto w-full max-w-lg px-3.5 py-4 sm:max-w-2xl sm:px-5 md:max-w-4xl lg:max-w-[1440px] lg:px-6 lg:py-6 xl:px-8">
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
      aria-label="Admin ERP navigation"
      className={cn(
        "no-scrollbar flex-1 overflow-x-hidden overflow-y-auto py-4",
        compact ? "space-y-3 px-2" : "space-y-5 px-3"
      )}
    >
      {NAV_GROUPS.map((group, groupIdx) => {
        const groupItems = ADMIN_NAV.filter((i) => i.group === group);
        return (
          <div key={group}>
            {compact ? (
              groupIdx > 0 ? (
                <div
                  className="mx-3 mb-2.5 h-px bg-white/[0.08]"
                  aria-hidden
                />
              ) : null
            ) : (
              <p className="font-mono-num mb-1.5 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-paper/38">
                {group}
              </p>
            )}

            <ul className="space-y-1">
              {groupItems.map((item) => {
                const active = isAdminNavActive(pathname, item);
                return (
                  <li key={item.href} className="relative">
                    <Link
                      href={item.href}
                      onClick={onSelect}
                      title={compact ? item.label : undefined}
                      aria-label={compact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center rounded-xl text-[13px] font-medium transition-colors duration-150",
                        compact
                          ? "mx-auto h-10 w-10 justify-center"
                          : "justify-between gap-2 px-2.5 py-2",
                        active
                          ? "text-white"
                          : "text-paper/68 hover:bg-white/[0.055] hover:text-white"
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
                          className="absolute inset-0 rounded-xl bg-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ring-1 ring-white/[0.1]"
                          aria-hidden
                        />
                      ) : null}

                      {active && !compact ? (
                        <span
                          className="absolute inset-y-2 left-0 z-10 w-[3px] rounded-r-full bg-[#2dd48f]"
                          aria-hidden
                        />
                      ) : null}

                      <span
                        className={cn(
                          "relative z-10 flex min-w-0 items-center",
                          compact ? "justify-center" : "gap-2.5"
                        )}
                      >
                        <AdminIcon
                          name={item.icon}
                          className={cn(
                            "h-[17px] w-[17px] shrink-0 transition-transform duration-150 group-hover:scale-105",
                            active
                              ? "text-[#4ade80]"
                              : "text-paper/50 group-hover:text-paper/90"
                          )}
                        />
                        {!compact ? (
                          <span className="truncate">{item.label}</span>
                        ) : null}
                      </span>

                      {compact &&
                      item.badgeKey === "disputes" &&
                      openDisputes > 0 ? (
                        <span
                          className="absolute right-1.5 top-1.5 z-10 h-2 w-2 rounded-full bg-amber ring-2 ring-[#062117]"
                          aria-label={`${openDisputes} open disputes`}
                        />
                      ) : null}

                      {!compact &&
                      item.badgeKey === "disputes" &&
                      openDisputes > 0 ? (
                        <span className="font-mono-num relative z-10 shrink-0 rounded-full bg-amber/20 px-1.5 py-0.5 text-[10px] font-bold text-amber">
                          {openDisputes}
                        </span>
                      ) : null}

                      {!compact &&
                      item.badgeKey === "rails" &&
                      enabledRails > 0 ? (
                        <span className="font-mono-num relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#5eead4]">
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
