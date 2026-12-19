"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ComponentType } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { LiquidDockIndicator } from "@/components/layout/LiquidDockIndicator";
import { MobileAppMenu } from "@/components/layout/MobileAppMenu";
import { cn } from "@/lib/cn";

export type ShellMobileTab = {
  href: string;
  label: string;
  icon:
    | "home"
    | "services"
    | "wallet"
    | "history"
    | "profile"
    | "users"
    | "ledger"
    | "settings";
  exact?: boolean;
  matchPrefixes?: string[];
};

const CUSTOMER_TABS: ShellMobileTab[] = [
  { href: "/dashboard", label: "Home", icon: "home", exact: true },
  {
    href: "/services",
    label: "Services",
    icon: "services",
    matchPrefixes: ["/services", "/buy"],
  },
  { href: "/wallet", label: "Wallet", icon: "wallet" },
  { href: "/history", label: "Activity", icon: "history" },
];

const MENU_TAB_INDEX = CUSTOMER_TABS.length; // 4

function isTabActive(path: string, tab: ShellMobileTab): boolean {
  if (tab.exact) return path === tab.href;
  if (tab.matchPrefixes) {
    return tab.matchPrefixes.some(
      (p) => path === p || path.startsWith(`${p}/`)
    );
  }
  return path === tab.href || path.startsWith(`${tab.href}/`);
}

export function BottomTabBar({
  name,
  phone,
  kycTier,
}: {
  name?: string;
  phone?: string;
  kycTier?: string;
}) {
  const path = usePathname();
  const prefersReduced = useReducedMotion();
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Instant optimistic tab index so the water droplet starts flowing on tap
  // before Next.js completes route navigation; auto-resets once `path` changes.
  const [optimistic, setOptimistic] = useState<{
    index: number;
    fromPath: string;
  } | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current != null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const routeTabIndex = CUSTOMER_TABS.findIndex((tab) => isTabActive(path, tab));
  const resolvedRouteIndex = routeTabIndex >= 0 ? routeTabIndex : MENU_TAB_INDEX;

  const activeIndex = menuOpen
    ? MENU_TAB_INDEX
    : optimistic && optimistic.fromPath === path
      ? optimistic.index
      : resolvedRouteIndex;

  const menuActive = activeIndex === MENU_TAB_INDEX;

  // Subtle physical dock micro-slosh in the direction of water travel
  const dockSloshX = useMotionValue(0);
  const prevActiveRef = useRef(activeIndex);
  useEffect(() => {
    if (prevActiveRef.current === activeIndex) return;
    const dir = activeIndex >= prevActiveRef.current ? 1 : -1;
    prevActiveRef.current = activeIndex;
    if (prefersReduced) return;
    const ctrl = animate(dockSloshX, [0, dir * 3.2, -dir * 1.1, 0], {
      duration: 0.48,
      times: [0, 0.32, 0.68, 1],
      ease: "easeInOut",
    });
    return () => ctrl.stop();
  }, [activeIndex, dockSloshX, prefersReduced]);

  function beginOptimisticSwitch(index: number) {
    if (menuOpen) setMenuOpen(false);
    if (index === resolvedRouteIndex) {
      setOptimistic(null);
      return;
    }
    setOptimistic({ index, fromPath: path });
    if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setOptimistic(null);
    }, 2600);
  }

  return (
    <>
      <nav
        className="pointer-events-none fixed inset-x-0 z-40 px-3 lg:hidden"
        style={{ bottom: "max(14px, env(safe-area-inset-bottom, 0px))" }}
        aria-label="Primary mobile"
      >
        <motion.div
          style={{ x: prefersReduced ? 0 : dockSloshX }}
          className="app-liquid-dock pointer-events-auto relative mx-auto grid h-[62px] w-full max-w-[424px] grid-cols-5 items-center rounded-full p-[5px]"
        >
          <LiquidDockIndicator activeIndex={activeIndex} count={5} />

          {CUSTOMER_TABS.map((tab, idx) => {
            const active = activeIndex === idx;
            const Icon = NAV_ICONS[tab.icon];

            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => beginOptimisticSwitch(idx)}
                data-haptic="navigation"
                aria-current={active ? "page" : undefined}
                className={cn(
                  "pressable relative z-10 flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-colors duration-200",
                  active ? "text-white" : "text-ink/52 hover:text-ink/82"
                )}
              >
                <motion.span
                  initial={false}
                  animate={
                    prefersReduced
                      ? undefined
                      : active
                        ? {
                            scale: [1, 1.2, 0.96, 1.08],
                            y: [0, -4, 0.8, -1.5],
                          }
                        : { scale: 1, y: 0 }
                  }
                  transition={
                    active
                      ? { duration: 0.46, times: [0, 0.35, 0.68, 1], ease: "easeOut" }
                      : { type: "spring", stiffness: 360, damping: 24 }
                  }
                  className="inline-flex"
                >
                  <Icon active={active} />
                </motion.span>
                <span className="leading-none tracking-tight">{tab.label}</span>
                <NavPendingIndicator active={active} />
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setOptimistic(null);
              setMenuOpen((prev) => !prev);
            }}
            data-haptic="navigation"
            aria-label="Open menu and account navigation"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            className={cn(
              "pressable relative z-10 flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-colors duration-200",
              menuActive ? "text-white" : "text-ink/52 hover:text-ink/82"
            )}
          >
            <motion.span
              initial={false}
              animate={
                prefersReduced
                  ? undefined
                  : menuActive
                    ? {
                        scale: [1, 1.2, 0.96, 1.08],
                        y: [0, -4, 0.8, -1.5],
                        rotate: menuOpen ? 90 : 0,
                      }
                    : { scale: 1, y: 0, rotate: 0 }
              }
              transition={
                menuActive
                  ? { duration: 0.46, times: [0, 0.35, 0.68, 1], ease: "easeOut" }
                  : { type: "spring", stiffness: 360, damping: 24 }
              }
              className="inline-flex"
            >
              <MenuIcon active={menuActive} open={menuOpen} />
            </motion.span>
            <span className="leading-none tracking-tight">Menu</span>
          </button>
        </motion.div>
      </nav>

      <MobileAppMenu
        id={menuId}
        open={menuOpen}
        onClose={closeMenu}
        name={name}
        phone={phone}
        kycTier={kycTier}
      />
    </>
  );
}

const NAV_ICONS = {
  home: HomeIcon,
  services: ServicesIcon,
  wallet: WalletIcon,
  history: ActivityIcon,
  profile: ProfileIcon,
  users: ProfileIcon,
  ledger: ActivityIcon,
  settings: ProfileIcon,
} satisfies Record<ShellMobileTab["icon"], ComponentType<{ active?: boolean }>>;

function NavPendingIndicator({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      className={cn(
        "absolute right-2 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px]",
        active
          ? "border-white/30 border-t-white"
          : "border-green/25 border-t-green"
      )}
      aria-hidden
    />
  );
}

function MenuIcon({ active, open }: { active?: boolean; open?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {open ? (
        <path d="M6 6l12 12M18 6 6 18" />
      ) : (
        <>
          <path d="M4 7h16" />
          <path d="M4 12h12" />
          <path d="M4 17h16" />
        </>
      )}
    </svg>
  );
}

function HomeIcon({ active }: { active?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      aria-hidden
    >
      <path
        d="m3 10.5 9-7 9 7V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ServicesIcon({ active }: { active?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      aria-hidden
    >
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

function WalletIcon({ active }: { active?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      aria-hidden
    >
      <rect x="3" y="6" width="18" height="13" rx="3" />
      <path d="M16 12.5h5" strokeLinecap="round" />
    </svg>
  );
}

function ActivityIcon({ active }: { active?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      aria-hidden
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5l3 2" strokeLinecap="round" />
    </svg>
  );
}

function ProfileIcon({ active }: { active?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2.1 : 1.85}
      aria-hidden
    >
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19c1.5-3 4-4.5 7-4.5S17.5 16 19 19" strokeLinecap="round" />
    </svg>
  );
}
