import type { IconName } from "@/components/ui/Icon";
import type { ServiceCode } from "@/lib/pricing/rules";

export const SERVICE_OPTIONS = [
  { key: "data", code: "DATA", label: "Data", detail: "SME & gifting", icon: "data" },
  { key: "airtime", code: "AIRTIME", label: "Airtime", detail: "All networks", icon: "phone" },
  { key: "electricity", code: "ELECTRICITY", label: "Electricity", detail: "Meter tokens", icon: "bolt" },
  { key: "cable", code: "CABLE", label: "Cable TV", detail: "DStv & GOtv", icon: "tv" },
  { key: "pins", code: "EXAM_PIN", label: "Exam pins", detail: "WAEC & more", icon: "cap" },
  { key: "identity", code: "IDENTITY", label: "Identity", detail: "NIN, BVN & CAC", icon: "id-card" },
] as const satisfies ReadonlyArray<{
  key: string;
  /** The switch in the admin price page that turns it on or off. */
  code: ServiceCode;
  label: string;
  detail: string;
  icon: IconName;
}>;

export type ServiceKey = (typeof SERVICE_OPTIONS)[number]["key"];
