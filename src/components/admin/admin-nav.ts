export type AdminNavIcon =
  | "overview"
  | "analytics"
  | "transactions"
  | "users"
  | "disputes"
  | "plans"
  | "rails"
  | "settings";

export type AdminNavItem = {
  href: string;
  label: string;
  shortLabel?: string;
  group: "CORE" | "OPERATIONS" | "INFRASTRUCTURE" | "GOVERNANCE";
  icon: AdminNavIcon;
  exact?: boolean;
  /** Additional legacy/child routes that keep this workspace active in the sidebar. */
  matchPrefixes?: string[];
  badgeKey?: "disputes" | "rails";
};

/**
 * Streamlined 8-workspace Admin ERP navigation (consolidated from 13 fragmented pages).
 * Legacy routes (/admin/wallets, /admin/services, /admin/gateways, /admin/integrations, /admin/audit)
 * stay mapped cleanly under their unified parent workspace tabs.
 */
export const ADMIN_NAV: readonly AdminNavItem[] = [
  {
    href: "/admin",
    label: "Overview",
    group: "CORE",
    icon: "overview",
    exact: true,
  },
  {
    href: "/admin/analytics",
    label: "Analytics",
    group: "CORE",
    icon: "analytics",
  },
  {
    href: "/admin/transactions",
    label: "Transactions",
    shortLabel: "Ledger",
    group: "CORE",
    icon: "transactions",
  },
  {
    href: "/admin/users",
    label: "Customers & Wallets",
    shortLabel: "Users",
    group: "OPERATIONS",
    icon: "users",
    matchPrefixes: ["/admin/users", "/admin/wallets"],
  },
  {
    href: "/admin/disputes",
    label: "Disputes",
    group: "OPERATIONS",
    icon: "disputes",
    badgeKey: "disputes",
  },
  {
    href: "/admin/rates",
    label: "Plans & Pricing",
    shortLabel: "Plans",
    group: "OPERATIONS",
    icon: "plans",
    matchPrefixes: ["/admin/rates", "/admin/services"],
  },
  {
    href: "/admin/providers",
    label: "Providers & Rails",
    shortLabel: "Rails",
    group: "INFRASTRUCTURE",
    icon: "rails",
    matchPrefixes: ["/admin/providers", "/admin/gateways", "/admin/integrations"],
    badgeKey: "rails",
  },
  {
    href: "/admin/settings",
    label: "Settings & Audit",
    shortLabel: "Settings",
    group: "GOVERNANCE",
    icon: "settings",
    matchPrefixes: ["/admin/settings", "/admin/audit"],
  },
];

export function isAdminNavActive(pathname: string, item: AdminNavItem): boolean {
  const normalized = pathname === "/" ? "/admin" : pathname;
  if (item.exact) {
    return normalized === item.href;
  }
  if (item.matchPrefixes?.length) {
    return item.matchPrefixes.some(
      (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
    );
  }
  return normalized === item.href || normalized.startsWith(`${item.href}/`);
}

export function resolveActiveAdminItem(pathname: string): AdminNavItem {
  return (
    ADMIN_NAV.find((item) => isAdminNavActive(pathname, item)) || ADMIN_NAV[0]
  );
}
