"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, type ComponentType } from "react";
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
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);

  const isMenuRoute = !CUSTOMER_TABS.some((tab) => isTabActive(path, tab));
  const menuActive = menuOpen || isMenuRoute;

  return (
    <>
      <nav
        className="pointer-events-none fixed inset-x-0 z-40 px-3 lg:hidden"
        style={{ bottom: "max(14px, env(safe-area-inset-bottom, 0px))" }}
        aria-label="Primary mobile"
      >
        <div className="app-liquid-dock pointer-events-auto mx-auto grid h-[62px] w-full max-w-[424px] grid-cols-5 items-center rounded-full p-[5px]">
          {CUSTOMER_TABS.map((tab) => {
            const active = !menuOpen && isTabActive(path, tab);
            const Icon = NAV_ICONS[tab.icon];

            return (
              <Link
                key={tab.href}
                href={tab.href}
                data-haptic="navigation"
                aria-current={active ? "page" : undefined}
                className={cn(
                  "pressable relative flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-all duration-200",
                  active
                    ? "app-liquid-dock-active text-white"
                    : "text-ink/52 hover:text-ink/82"
                )}
              >
                <Icon active={active} />
                <span className="leading-none tracking-tight">{tab.label}</span>
                <NavPendingIndicator active={active} />
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            data-haptic="navigation"
            aria-label="Open menu and account navigation"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            className={cn(
              "pressable relative flex h-[50px] flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-semibold transition-all duration-200",
              menuActive
                ? "app-liquid-dock-active text-white"
                : "text-ink/52 hover:text-ink/82"
            )}
          >
            <MenuIcon active={menuActive} open={menuOpen} />
            <span className="leading-none tracking-tight">Menu</span>
          </button>
        </div>
      </nav>

      <MobileAppMenu
        id={menuId}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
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
