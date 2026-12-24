"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState, useTransition } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { performClientLogout } from "@/lib/auth/client-logout";
import { resolveAuthDestination } from "@/lib/domains";
import { formatKycTierLabel, getUserInitials } from "@/components/layout/app-nav";

type SidebarItem = {
  href: string;
  label: string;
  icon: IconName;
  badge?: string;
  matchPath: string;
  matchService?: string | string[];
};

const SIDEBAR_GROUPS: { label: string; items: SidebarItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Home", icon: "home", matchPath: "/dashboard" },
      { href: "/wallet", label: "Wallet & transfers", icon: "wallet", matchPath: "/wallet" },
      { href: "/history", label: "Activity & receipts", icon: "receipt", matchPath: "/history" },
      { href: "/analytics", label: "Analytics", icon: "chart", matchPath: "/analytics" },
    ],
  },
  {
    label: "Services",
    items: [
      {
        href: "/services?service=data",
        label: "Buy data",
        icon: "data",
        badge: "Best",
        matchPath: "/services",
        matchService: ["data", ""],
      },
      {
        href: "/services?service=airtime",
        label: "Airtime",
        icon: "phone",
        matchPath: "/services",
        matchService: "airtime",
      },
      {
        href: "/services?service=electricity",
        label: "Electricity",
        icon: "bolt",
        matchPath: "/services",
        matchService: "electricity",
      },
      {
        href: "/services?service=cable",
        label: "Cable & exam pins",
        icon: "tv",
        matchPath: "/services",
        matchService: ["cable", "pins"],
      },
      {
        href: "/services?service=identity",
        label: "NIN & BVN",
        icon: "id-card",
        badge: "New",
        matchPath: "/services",
        matchService: "identity",
      },
      {
        href: "/schedules",
        label: "Auto-pay schedules",
        icon: "repeat",
        matchPath: "/schedules",
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        href: "/referrals",
        label: "Referrals & rewards",
        icon: "gift",
        matchPath: "/referrals",
      },
      { href: "/agent", label: "Agent & API", icon: "code", badge: "Soon", matchPath: "/agent" },
      { href: "/settings", label: "Settings & security", icon: "settings", matchPath: "/settings" },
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
  const path = usePathname();
  const helpActive = path === "/help" || path.startsWith("/help/");
  const initials = getUserInitials(name, phone);
  const displayName = name?.trim() || phone || "DataGrid member";
  const tierLabel = formatKycTierLabel(kycTier);

  return (
    <aside
      className={cn(
        "app-sidebar flex h-full shrink-0 flex-col text-ink transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[76px]" : "w-64"
      )}
    >
      <div
        className={cn(
          "flex items-center",
          collapsed ? "flex-col gap-2 px-3 pb-2 pt-4" : "h-[68px] justify-between gap-2 pl-5 pr-3"
        )}
      >
        <Link
          href="/dashboard"
          className="flex min-w-0 items-center rounded-control"
          aria-label="DataGrid home"
        >
          {collapsed ? (
            <BrandLogo priority alt="" className="w-9" />
          ) : (
            <BrandLogo variant="lockup" priority />
          )}
        </Link>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-control text-ink/60 transition hover:bg-well hover:text-ink"
        >
          <Icon name={collapsed ? "chevron-right" : "chevron-left"} size={18} />
        </button>
      </div>

      <Suspense fallback={<div className="flex-1" />}>
        <SidebarNav collapsed={collapsed} />
      </Suspense>

      <div className="border-t border-line p-3">
        <Link
          href="/help"
          title={collapsed ? "Help & support" : undefined}
          aria-label={collapsed ? "Help & support" : undefined}
          aria-current={helpActive ? "page" : undefined}
          className={cn(
            "mb-2 flex h-10 items-center gap-3 rounded-control px-3 text-[13px] transition",
            collapsed && "justify-center px-0",
            helpActive
              ? "bg-brand-soft font-semibold text-brand-hover"
              : "font-medium text-ink/72 hover:bg-well hover:text-ink"
          )}
        >
          <Icon name="help" size={18} className={helpActive ? "text-brand" : "text-ink/60"} />
          <span className={collapsed ? "sr-only" : "truncate"}>Help &amp; support</span>
        </Link>

        <div
          className={cn(
            "flex items-center gap-1",
            collapsed
              ? "flex-col"
              : "rounded-card border border-line bg-canvas p-1.5"
          )}
        >
          <Link
            href="/settings"
            title={collapsed ? displayName : undefined}
            aria-label={collapsed ? displayName : undefined}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control p-1 transition hover:bg-well"
          >
            <span className="num grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">
              {initials}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold leading-tight text-ink">
                  {displayName}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-ink/60">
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
            className="grid h-9 w-9 shrink-0 place-items-center rounded-control text-ink/60 transition hover:bg-danger-soft hover:text-danger disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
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
      className="slide-nav no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-1"
      aria-label="Desktop primary"
    >
      {SIDEBAR_GROUPS.map((group, groupIndex) => (
        <div
          key={group.label}
          className={cn(
            groupIndex > 0 && (collapsed ? "mt-2 border-t border-line pt-2" : "mt-4")
          )}
        >
          <p
            className={cn(
              "mb-1 px-3 text-xs font-medium text-ink/60",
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
                      "flex min-h-[38px] items-center gap-3 rounded-control px-3 text-[13px] transition",
                      collapsed && "justify-center px-0",
                      active
                        ? "bg-brand-soft font-semibold text-brand-hover"
                        : "font-medium text-ink/72 hover:bg-well hover:text-ink"
                    )}
                  >
                    <Icon
                      name={item.icon}
                      size={18}
                      className={active ? "text-brand" : "text-ink/60"}
                    />
                    <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>
                      {item.label}
                    </span>
                    {!collapsed && item.badge && (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                          active ? "bg-card text-brand-hover" : "bg-well text-ink/60"
                        )}
                      >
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
