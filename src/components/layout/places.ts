import type { GlyphName } from "@/components/ui/Glyph";

/** Where a customer can go. The dock, the desktop rail and the menu all read from here. */
export type Place = {
  href: string;
  label: string;
  glyph: GlyphName;
  /** Other addresses that belong to it. */
  also?: string[];
  note?: string;
  badge?: string;
};

export const HOME: Place = { href: "/dashboard", label: "Home", glyph: "home" };
export const BUY: Place = { href: "/services", label: "Buy", glyph: "buy", also: ["/buy"] };
export const WALLET: Place = { href: "/wallet", label: "Wallet", glyph: "wallet" };
export const ACTIVITY: Place = { href: "/history", label: "Activity", glyph: "activity" };

/** Everything that is not in the phone's dock. */
export const MORE: Place[] = [
  { href: "/analytics", label: "Insights", glyph: "insights", note: "Where your money goes" },
  { href: "/schedules", label: "Auto-pay", glyph: "autopay", note: "Purchases that repeat" },
  { href: "/referrals", label: "Refer", glyph: "refer", note: "Invite people and earn" },
  { href: "/agent", label: "Agent", glyph: "agent", note: "Reseller prices and API", badge: "Soon" },
];

export const HELP: Place = { href: "/help", label: "Help", glyph: "help", note: "Tickets, disputes and chat" };
export const PROFILE: Place = {
  href: "/settings",
  label: "Profile",
  glyph: "settings",
  note: "PIN, sign-in codes and NIN",
};

export type ServicePlace = { href: string; label: string; glyph: GlyphName; note: string };

export const SERVICES: ServicePlace[] = [
  { href: "/services?service=data", label: "Data", glyph: "data", note: "Four networks" },
  { href: "/services?service=airtime", label: "Airtime", glyph: "airtime", note: "Any amount" },
  { href: "/services?service=electricity", label: "Electricity", glyph: "electricity", note: "Token or bill" },
  { href: "/services?service=cable", label: "Cable TV", glyph: "cable", note: "DStv, GOtv, StarTimes" },
  { href: "/services?service=pins", label: "Exam pins", glyph: "pins", note: "WAEC, NECO, NABTEB" },
  { href: "/services?service=identity", label: "NIN & BVN", glyph: "identity", note: "Slips and checks" },
];

export function isAt(path: string, place: Place): boolean {
  return [place.href, ...(place.also ?? [])].some((p) => path === p || path.startsWith(`${p}/`));
}

const OPEN_MENU = "datagrid:open-menu";
export const openAppMenu = () => window.dispatchEvent(new Event(OPEN_MENU));
export function onOpenAppMenu(open: () => void): () => void {
  window.addEventListener(OPEN_MENU, open);
  return () => window.removeEventListener(OPEN_MENU, open);
}
