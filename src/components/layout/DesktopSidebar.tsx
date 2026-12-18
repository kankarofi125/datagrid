"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, useTransition } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { cn } from "@/lib/cn";
import { performClientLogout } from "@/lib/auth/client-logout";
import {
  MARKETING_ORIGIN,
  isSubdomainRoutingActive,
  resolveAuthDestination,
} from "@/lib/domains";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";

type SidebarItem = {
  href: string;
  label: string;
  icon:
    | "home"
    | "wallet"
    | "history"
    | "analytics"
    | "data"
    | "airtime"
    | "power"
    | "cable"
    | "identity"
    | "schedules"
    | "referrals"
    | "agent"
    | "settings";
  badge?: string;
  matchPath: string;
  matchService?: string | string[];
};

const SIDEBAR_GROUPS: { label: string; items: SidebarItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Home", icon: "home", matchPath: "/dashboard" },
      { href: "/wallet", label: "Wallet & Transfers", icon: "wallet", matchPath: "/wallet" },
      { href: "/history", label: "Activity & Receipts", icon: "history", matchPath: "/history" },
      { href: "/analytics", label: "Analytics", icon: "analytics", matchPath: "/analytics" },
    ],
  },
  {
    label: "Services",
    items: [
      {
        href: "/services?service=data",
        label: "Buy Data",
        icon: "data",
        badge: "Best",
        matchPath: "/services",
        matchService: ["data", ""],
      },
      {
        href: "/services?service=airtime",
        label: "Airtime",
        icon: "airtime",
        matchPath: "/services",
        matchService: "airtime",
      },
      {
        href: "/services?service=electricity",
        label: "Electricity",
        icon: "power",
        matchPath: "/services",
        matchService: "electricity",
      },
      {
        href: "/services?service=cable",
        label: "Cable & Exam Pins",
        icon: "cable",
        matchPath: "/services",
        matchService: ["cable", "pins"],
      },
      {
        href: "/services?service=identity",
        label: "Identity (NIN & BVN)",
        icon: "identity",
        badge: "New",
        matchPath: "/services",
        matchService: "identity",
      },
      {
        href: "/schedules",
        label: "Auto-Pay Schedules",
        icon: "schedules",
        matchPath: "/schedules",
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        href: "/referrals",
        label: "Referrals & Rewards",
        icon: "referrals",
        matchPath: "/referrals",
      },
      { href: "/agent", label: "Agent & API", icon: "agent", badge: "Soon", matchPath: "/agent" },
      { href: "/settings", label: "Settings & Security", icon: "settings", matchPath: "/settings" },
    ],
  },
];

export function DesktopSidebar({
  name,
  phone,
  kycTier,
}: {
  name?: string;
  phone?: string;
  kycTier?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [pending, startTransition] = useTransition();
  const initials = getUserInitials(name, phone);
  const displayName = name?.trim() || phone || "DataGrid Member";
  const tierLabel = formatKycTierLabel(kycTier);
  const supportHref = isSubdomainRoutingActive()
    ? `${MARKETING_ORIGIN}/support`
    : "/support";

  return (
    <aside
      className={cn(
        "app-sidebar flex h-full shrink-0 flex-col border-r border-white/[0.08] text-[#f5f3ec] transition-[width] duration-300 ease-[cubic-bezier(.16,1,.3,1)]",
        collapsed ? "w-[74px]" : "w-[236px]"
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex items-center border-b border-white/[0.07]",
          collapsed ? "flex-col gap-2.5 px-2 py-4" : "justify-between gap-2.5 px-[18px] py-4"
        )}
      >
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center gap-2.5"
          aria-label="DataGrid home"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-white/14 bg-white/[0.07] p-1 shadow-[0_8px_18px_-10px_rgba(0,0,0,0.65)]">
            <BrandLogo variant="mark" tone="inverse" priority alt="" className="w-full" />
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.02em] text-white">
                DataGrid
              </span>
              <span className="font-mono-num block truncate text-[10px] text-white/42">
                app.datagrid-ng.com
              </span>
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            aria-hidden
          >
            <path
              d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Navigation groups */}
      <Suspense fallback={<div className="flex-1" />}>
        <SidebarNav collapsed={collapsed} />
      </Suspense>

      {/* User Identity + Support & Sign Out Footer */}
      <div className={cn("border-t border-white/[0.08]", collapsed ? "p-2.5" : "p-3.5")}>
        <div
          className={cn(
            "flex items-center",
            collapsed ? "flex-col gap-2" : "justify-between gap-2"
          )}
        >
          <Link
            href="/settings"
            title={collapsed ? displayName : undefined}
            className="flex min-w-0 items-center gap-2.5 rounded-xl p-1 transition hover:bg-white/[0.06]"
          >
            <span className="font-mono-num grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full border border-white/15 bg-[#168653]/35 text-[11px] font-bold text-[#86efac]">
              {initials}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold text-white">
                  {displayName}
                </span>
                <span className="font-mono-num block truncate text-[10px] text-[#6ee7b7]">
                  {tierLabel}
                </span>
              </span>
            )}
          </Link>

          <button
            type="button"
            disabled={pending}
            title="Sign out"
            aria-label="Sign out"
            onClick={() =>
              startTransition(async () => {
                await performClientLogout(
                  "/api/auth/logout",
                  resolveAuthDestination("/login")
                );
              })
            }
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-white/55 transition hover:border-red-400/30 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-50"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              aria-hidden
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" />
              <path d="m16 17 5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {!collapsed && (
          <a
            href={supportHref}
            className="mt-2.5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 font-mono-num text-[10px] font-medium tracking-wide text-white/55 transition hover:bg-white/[0.08] hover:text-white"
          >
            <span>Help &amp; Support</span>
            <span aria-hidden>↗</span>
          </a>
        )}
      </div>
    </aside>
  );
}

function SidebarNav({ collapsed }: { collapsed: boolean }) {
  const path = usePathname();
  const searchParams = useSearchParams();
  const activeService = searchParams.get("service") || "";

  function isItemActive(item: SidebarItem): boolean {
    if (item.matchPath === "/services") {
      if (path === "/services") {
        if (!item.matchService) return true;
        if (Array.isArray(item.matchService)) {
          return item.matchService.includes(activeService);
        }
        return activeService === item.matchService;
      }
      if (path.startsWith("/buy/")) {
        const sub = path.replace("/buy/", "");
        if (Array.isArray(item.matchService)) return item.matchService.includes(sub);
        return item.matchService === sub;
      }
      return false;
    }
    return path === item.matchPath || path.startsWith(`${item.matchPath}/`);
  }

  return (
    <nav
      className={cn(
        "no-scrollbar flex-1 space-y-4 overflow-y-auto py-4",
        collapsed ? "px-2" : "px-3"
      )}
      aria-label="Desktop primary"
    >
      {SIDEBAR_GROUPS.map((group) => (
        <div key={group.label}>
          <p
            className={cn(
              "font-mono-num mb-1.5 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white/35",
              collapsed && "sr-only"
            )}
          >
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isItemActive(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-[38px] items-center justify-between rounded-[11px] px-2.5 text-[13px] transition",
                      collapsed && "justify-center px-2",
                      active
                        ? "border border-white/10 bg-white/10 font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.08)_inset]"
                        : "border border-transparent font-medium text-white/68 hover:bg-white/[0.06] hover:text-white"
                    )}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#34d399]"
                        aria-hidden
                      />
                    )}
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "shrink-0 transition",
                          active ? "text-[#4ade80]" : "text-white/60"
                        )}
                      >
                        <NavIcon name={item.icon} />
                      </span>
                      <span className={collapsed ? "sr-only" : "truncate"}>
                        {item.label}
                      </span>
                    </span>
                    {!collapsed && item.badge && (
                      <span className="font-mono-num shrink-0 text-[10px] font-semibold text-[#4ade80]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NavIcon({ name }: { name: SidebarItem["icon"] }) {
  const props = {
    width: 15,
    height: 15,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "home":
      return (
        <svg {...props}>
          <path d="m3 10.5 9-7 9 7V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M16 12.5h5" strokeLinecap="round" />
        </svg>
      );
    case "history":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v5l3 2" strokeLinecap="round" />
        </svg>
      );
    case "analytics":
      return (
        <svg {...props}>
          <path d="M4 19h16M7 15v-4M12 15V7M17 15v-6" strokeLinecap="round" />
        </svg>
      );
    case "data":
      return (
        <svg {...props}>
          <path d="M4.5 11.5a11 11 0 0 1 15 0" strokeLinecap="round" />
          <path d="M7.8 14.8a6.5 6.5 0 0 1 8.4 0" strokeLinecap="round" />
          <circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "airtime":
      return (
        <svg {...props}>
          <rect x="6" y="3" width="12" height="18" rx="2" />
          <path d="M11 17h2" strokeLinecap="round" />
        </svg>
      );
    case "power":
      return (
        <svg {...props}>
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" strokeLinejoin="round" />
        </svg>
      );
    case "cable":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M8 21h8" strokeLinecap="round" />
        </svg>
      );
    case "identity":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <circle cx="8.5" cy="10.5" r="2" />
          <path d="M5.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4" strokeLinecap="round" />
          <path d="M14 9.5h4.5M14 13h3.5" strokeLinecap="round" />
        </svg>
      );
    case "schedules":
      return (
        <svg {...props}>
          <path d="M21 12a9 9 0 1 1-2.6-6.4" strokeLinecap="round" />
          <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "referrals":
      return (
        <svg {...props}>
          <path d="M20 12v8H4v-8" />
          <path d="M2 7h20v5H2z" />
          <path d="M12 20V7" />
        </svg>
      );
    case "agent":
      return (
        <svg {...props}>
          <path d="m8 9-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "settings":
      return (
        <svg {...props}>
          <path d="M12 3 4 7v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7l-8-4Z" strokeLinejoin="round" />
        </svg>
      );
  }
}
