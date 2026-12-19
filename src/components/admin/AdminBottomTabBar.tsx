"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import {
  isAdminNavActive,
  type AdminNavItem,
} from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/AdminNavIcon";
import { LiquidDockIndicator } from "@/components/layout/LiquidDockIndicator";
import { cn } from "@/lib/cn";

const MOBILE_DOCK_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Overview", group: "CORE", icon: "overview", exact: true },
  {
    href: "/admin/transactions",
    label: "Ledger",
    group: "CORE",
    icon: "transactions",
    matchPrefixes: ["/admin/transactions", "/admin/analytics"],
  },
  {
    href: "/admin/users",
    label: "Users",
    group: "OPERATIONS",
    icon: "users",
    matchPrefixes: ["/admin/users", "/admin/wallets", "/admin/disputes"],
  },
  {
    href: "/admin/providers",
    label: "Rails",
    group: "INFRASTRUCTURE",
    icon: "rails",
    matchPrefixes: ["/admin/providers", "/admin/gateways", "/admin/integrations"],
  },
];

const MENU_TAB_INDEX = MOBILE_DOCK_ITEMS.length; // 4

/**
 * Floating white Liquid-Glass capsule dock for Mobile Admin ERP —
 * unified 1-for-1 with the Option A Customer App dock using the water-droplet liquid engine.
 */
export function AdminBottomTabBar({
  menuOpen = false,
  drawerId,
  onOpenMenu,
}: {
  menuOpen?: boolean;
  drawerId?: string;
  onOpenMenu?: () => void;
}) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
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

  const routeIndex = MOBILE_DOCK_ITEMS.findIndex((item) =>
    isAdminNavActive(pathname, item)
  );
  const resolvedRouteIndex = routeIndex >= 0 ? routeIndex : MENU_TAB_INDEX;

  const activeIndex = menuOpen
    ? MENU_TAB_INDEX
    : optimistic && optimistic.fromPath === pathname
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
    if (index === resolvedRouteIndex) {
      setOptimistic(null);
      return;
    }
    setOptimistic({ index, fromPath: pathname });
    if (resetTimerRef.current != null) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setOptimistic(null);
    }, 2600);
  }

  return (
    <nav
      aria-label="Admin mobile navigation"
      className="pointer-events-none fixed inset-x-0 z-40 px-3 lg:hidden"
      style={{ bottom: "max(14px, env(safe-area-inset-bottom, 0px))" }}
    >
      <motion.div
        style={{ x: prefersReduced ? 0 : dockSloshX }}
        className="app-liquid-dock pointer-events-auto relative mx-auto grid h-[62px] w-full max-w-[424px] grid-cols-5 items-center rounded-full p-[5px]"
      >
        <LiquidDockIndicator activeIndex={activeIndex} count={5} />

        {MOBILE_DOCK_ITEMS.map((item, idx) => {
          const active = activeIndex === idx;
          return (
            <Link
              key={item.href}
              href={item.href}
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
                <AdminIcon
                  name={item.icon}
                  className={cn(
                    "h-[17px] w-[17px] transition-colors duration-200",
                    active ? "text-white" : "text-ink/55"
                  )}
                />
              </motion.span>
              <span className="leading-none tracking-tight">{item.label}</span>
              <DockPending active={active} />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setOptimistic(null);
            onOpenMenu?.();
          }}
          data-haptic="navigation"
          aria-label="Open admin menu"
          aria-expanded={menuOpen}
          aria-controls={drawerId}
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
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={menuActive ? 2.15 : 1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {menuOpen ? (
                <path d="M6 6l12 12M18 6 6 18" />
              ) : (
                <>
                  <path d="M4 7h16" />
                  <path d="M4 12h12" />
                  <path d="M4 17h16" />
                </>
              )}
            </svg>
          </motion.span>
          <span className="leading-none tracking-tight">Menu</span>
        </button>
      </motion.div>
    </nav>
  );
}

function DockPending({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className={cn(
        "absolute right-2.5 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px]",
        active
          ? "border-white/30 border-t-white"
          : "border-green/25 border-t-green"
      )}
      aria-hidden
    />
  );
}
