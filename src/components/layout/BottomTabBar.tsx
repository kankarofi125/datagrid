"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MobileAppMenu } from "@/components/layout/MobileAppMenu";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

type Tab = {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
  matchPrefixes?: string[];
  /** Raised centre action. */
  raised?: boolean;
};

const CUSTOMER_TABS: Tab[] = [
  { href: "/dashboard", label: "Home", icon: "home", exact: true },
  { href: "/history", label: "Activity", icon: "activity" },
  {
    href: "/services",
    label: "Pay",
    icon: "grid",
    matchPrefixes: ["/services", "/buy"],
    raised: true,
  },
  { href: "/wallet", label: "Wallet", icon: "wallet" },
];

const MENU_TAB_INDEX = CUSTOMER_TABS.length; // 4

function isTabActive(path: string, tab: Tab): boolean {
  if (tab.exact) return path === tab.href;
  if (tab.matchPrefixes) {
    return tab.matchPrefixes.some(
      (p) => path === p || path.startsWith(`${p}/`)
    );
  }
  return path === tab.href || path.startsWith(`${tab.href}/`);
}

const SLOT_CLASS =
  "pressable group relative flex h-full min-w-0 flex-col items-center justify-end gap-1 pb-2 text-[11px] leading-none transition-colors";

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
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Optimistic active tab so the slot lights up on tap, before Next.js
  // completes route navigation; auto-resets once `path` changes.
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
        className="app-tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
        aria-label="Primary mobile"
      >
        <div className="relative mx-auto grid h-(--tabbar-h) w-full max-w-lg grid-cols-5">
          {/* Slides to the current tab. The raised Pay button shows its own state. */}
          <span
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 flex w-1/5 justify-center transition-[transform,opacity] duration-300 ease-(--ease-out-expo) motion-reduce:transition-none"
            style={{
              transform: `translateX(${activeIndex * 100}%)`,
              opacity: CUSTOMER_TABS[activeIndex]?.raised ? 0 : 1,
            }}
          >
            <span className="h-[3px] w-6 rounded-b-full bg-brand" />
          </span>
          {CUSTOMER_TABS.map((tab, idx) => {
            const active = activeIndex === idx;

            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => beginOptimisticSwitch(idx)}
                data-haptic="navigation"
                aria-current={active ? "page" : undefined}
                className={cn(
                  SLOT_CLASS,
                  active ? "font-semibold text-brand" : "font-medium text-ink/60"
                )}
              >
                {tab.raised ? (
                  <span
                    className={cn(
                      "absolute -top-4 grid h-[52px] w-[52px] place-items-center rounded-[18px] ring-4 ring-card transition-[color,background-color,scale] duration-150 group-active:scale-90 motion-reduce:transition-none",
                      // On checkout pages the page's own red button is the action, so Pay steps back.
                      active ? "bg-brand-soft text-brand" : "bg-brand text-white shadow-brand"
                    )}
                  >
                    <Icon name={tab.icon} size={24} />
                  </span>
                ) : (
                  <TabIcon active={active}>
                    <Icon name={tab.icon} size={22} strokeWidth={active ? 2.1 : 1.75} />
                  </TabIcon>
                )}
                <span>{tab.label}</span>
                <NavPendingIndicator />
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
              SLOT_CLASS,
              menuActive ? "font-semibold text-brand" : "font-medium text-ink/60"
            )}
          >
            <TabIcon active={menuActive}>
              <Icon name="menu" size={22} strokeWidth={menuActive ? 2.1 : 1.75} />
            </TabIcon>
            <span>Menu</span>
          </button>
        </div>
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

/** The current tab's icon lifts a little. A transition, so it never blinks. */
function TabIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "transition-[translate,scale] duration-200 ease-(--ease-out-expo) motion-reduce:transition-none",
        active && "-translate-y-0.5 scale-110"
      )}
    >
      {children}
    </span>
  );
}

function NavPendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      className="absolute right-2 top-2 h-2 w-2 animate-spin rounded-full border-[1.5px] border-brand/25 border-t-brand"
      aria-hidden
    />
  );
}
