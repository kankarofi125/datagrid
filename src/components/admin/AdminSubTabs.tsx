"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type AdminSubTab = {
  href: string;
  label: string;
  count?: number;
};

export const CUSTOMERS_TABS: readonly AdminSubTab[] = [
  { href: "/admin/users", label: "Customers" },
  { href: "/admin/wallets", label: "Wallet adjustments" },
];

export const INFRA_TABS: readonly AdminSubTab[] = [
  { href: "/admin/providers", label: "Providers" },
  { href: "/admin/gateways", label: "Payment gateways" },
  { href: "/admin/integrations", label: "Integrations" },
];

export const GOVERNANCE_TABS: readonly AdminSubTab[] = [
  { href: "/admin/settings", label: "Platform settings" },
  { href: "/admin/audit", label: "Audit trail" },
  { href: "/admin/team", label: "Admin access" },
];

const WORKSPACES = [
  { tabs: CUSTOMERS_TABS, ariaLabel: "Customers and wallets sections" },
  { tabs: INFRA_TABS, ariaLabel: "Providers and gateways sections" },
  { tabs: GOVERNANCE_TABS, ariaLabel: "Settings and audit sections" },
];

/** The current page's workspace tabs. Rendered by the shell so they stay mounted. */
export function WorkspaceTabs({ className }: { className?: string }) {
  const pathname = useAdminPath();
  const workspace = WORKSPACES.find((w) => w.tabs.some((tab) => tab.href === pathname));
  if (!workspace) return null;
  return <AdminSubTabs key={workspace.ariaLabel} {...workspace} className={className} />;
}

/** On the admin subdomain the proxy also serves these pages without the "/admin" prefix. */
function useAdminPath() {
  const pathname = usePathname();
  return pathname.startsWith("/admin") ? pathname : `/admin${pathname}`;
}

/** Route tabs shared by a workspace's pages: well track, white active thumb. */
export function AdminSubTabs({
  tabs,
  ariaLabel,
  className,
}: {
  tabs: readonly AdminSubTab[];
  ariaLabel: string;
  className?: string;
}) {
  const pathname = useAdminPath();

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "slide-nav no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-control bg-well p-1 [--slide-bg:var(--thumb)] [--slide-radius:9px] [--slide-shadow:var(--shadow-soft)] sm:w-fit",
        className
      )}
    >
      {tabs.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "pressable flex min-h-11 flex-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-3.5 text-[13px] transition-colors lg:min-h-8",
              active
                ? "bg-card font-semibold text-ink shadow-soft"
                : "font-medium text-ink/72 hover:text-ink"
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "num rounded-full px-1.5 py-0.5 text-[11px]",
                  active ? "bg-brand-soft text-brand-hover" : "bg-card text-ink/60"
                )}
              >
                {tab.count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
