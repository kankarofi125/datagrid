import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";

export type DashboardIconName =
  | "airtime"
  | "calendar"
  | "cable"
  | "data"
  | "exam"
  | "history"
  | "identity"
  | "power"
  | "referrals"
  | "settings"
  | "wallet";

const MAP: Record<DashboardIconName, IconName> = {
  airtime: "phone",
  calendar: "calendar",
  cable: "tv",
  data: "data",
  exam: "cap",
  history: "clock",
  identity: "id-card",
  power: "bolt",
  referrals: "users",
  settings: "settings",
  wallet: "wallet",
};

export function DashboardIcon({
  name,
  className,
}: {
  name: DashboardIconName;
  className?: string;
}) {
  return <Icon name={MAP[name]} className={cn("h-5 w-5", className)} />;
}
