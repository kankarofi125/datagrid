/** The title in the bar at the top, for phone and desktop. */
const TITLES: [prefix: string, title: string][] = [
  ["/history/", "Receipt"],
  ["/history", "Activity"],
  ["/services", "Buy"],
  ["/buy", "Buy"],
  ["/wallet", "Wallet"],
  ["/analytics", "Insights"],
  ["/schedules", "Auto-pay"],
  ["/referrals", "Refer and earn"],
  ["/agent", "Agent and API"],
  ["/settings", "Profile"],
  ["/help", "Help"],
];

export function pageTitle(path: string): string {
  return TITLES.find(([prefix]) => path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`))?.[1] ?? "DataGrid";
}

/** Where Back goes when there is no page to go back to. */
export function parentOf(path: string): string {
  if (path.startsWith("/history/")) return "/history";
  if (path.startsWith("/buy/")) return "/services";
  return "/dashboard";
}
