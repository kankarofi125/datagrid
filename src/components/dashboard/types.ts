import { NETWORK_LABELS, type NetworkCode } from "@/lib/phone";
import { formatServiceLabel } from "@/components/ui/StatusBadge";
import type { IconName } from "@/components/ui/Icon";
import type { ServiceCode } from "@/lib/pricing/rules";

export type DashboardTx = {
  id: string;
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone: string | null;
  networkCode: string | null;
  planId: string | null;
  planName: string | null;
  meterNumber: string | null;
  smartCardNumber: string | null;
  customerName: string | null;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
  createdAt: string;
  /** True for money received from another wallet. */
  incoming?: boolean;
};

export type DashboardQuickPlan = {
  id: string;
  networkCode: NetworkCode;
  name: string;
  type: string;
  validityDays: number;
  /** What this customer pays: resellers may pay less. */
  price: number;
};

export type DashboardBeneficiary = {
  id: string;
  label: string;
  phone: string | null;
  networkCode: string | null;
};

export type DashboardNetwork = {
  code: NetworkCode;
  name: string;
  status: string;
  uptimePct: number;
};

export type DashboardSpendSummary = {
  monthlyTotal: number;
  commissionBalance: number;
  dataPct: number;
  powerPct: number;
  otherPct: number;
  sparkline: number[];
};

export type DashboardProps = {
  name: string;
  phone: string;
  balance: number;
  recentTx: DashboardTx[];
  repeatTx: DashboardTx[];
  networks: DashboardNetwork[];
  /** False: switched off by an admin. */
  services: Record<ServiceCode, boolean>;
  quickPlans: DashboardQuickPlan[];
  beneficiaries: DashboardBeneficiary[];
  spend: DashboardSpendSummary;
};

export function repeatHref(tx: DashboardTx): string {
  if (tx.service === "DATA") {
    return `/services?service=data&phone=${encodeURIComponent(tx.phone || "")}&planId=${encodeURIComponent(tx.planId || "")}`;
  }
  if (tx.service === "AIRTIME") {
    return `/services?service=airtime&phone=${encodeURIComponent(tx.phone || "")}&amount=${tx.faceValue ?? tx.amount}`;
  }
  if (tx.service === "ELECTRICITY") {
    return "/services?service=electricity";
  }
  if (tx.service === "CABLE") {
    return "/services?service=cable";
  }
  if (tx.service === "IDENTITY") {
    return "/services?service=identity";
  }
  return "/services";
}

export function isCreditService(service: string): boolean {
  return (
    service === "WALLET_FUND" ||
    service === "COMMISSION_PAYOUT" ||
    service === "REFUND"
  );
}

/** Money coming in: deposits, payouts, refunds and received transfers. */
export function isCreditTx(tx: DashboardTx): boolean {
  return Boolean(tx.incoming) || isCreditService(tx.service);
}

function networkLabel(code: string | null): string {
  return code ? NETWORK_LABELS[code as NetworkCode] ?? code : "";
}

export function txTitle(tx: DashboardTx): string {
  if (tx.service === "DATA") {
    if (tx.planName) {
      const label = networkLabel(tx.networkCode);
      const upper = tx.planName.toUpperCase();
      const net =
        label && !upper.includes(label.toUpperCase()) && !upper.includes(tx.networkCode!)
          ? `${label} `
          : "";
      return `${net}${tx.planName}`;
    }
    return tx.networkCode ? `${networkLabel(tx.networkCode)} data` : "Data bundle";
  }
  if (tx.service === "AIRTIME") {
    return tx.networkCode ? `${networkLabel(tx.networkCode)} airtime` : "Airtime top-up";
  }
  if (tx.service === "WALLET_FUND") return "Wallet deposit";
  if (tx.service === "WALLET_TRANSFER") {
    // For transfers, customerName carries the other party's name.
    if (tx.customerName) return `Transfer ${tx.incoming ? "from" : "to"} ${tx.customerName}`;
    return tx.incoming ? "Transfer received" : "Transfer sent";
  }
  if (tx.service === "ELECTRICITY") return "Electricity token";
  if (tx.service === "CABLE") return "Cable TV renewal";
  if (tx.service === "EXAM_PIN") return "Exam result PIN";
  if (tx.service === "IDENTITY") return tx.planName || "Identity verification";
  if (tx.service === "COMMISSION_PAYOUT") return "Referral payout";
  return formatServiceLabel(tx.service);
}

export function txSubtitle(tx: DashboardTx): string {
  if (tx.phone) return tx.phone;
  if (tx.meterNumber) return `Meter ${tx.meterNumber}`;
  if (tx.smartCardNumber) return `IUC ${tx.smartCardNumber}`;
  if (tx.service === "WALLET_FUND") return "Instant funding";
  return tx.orderRef;
}

const CARRIER_DOT: Record<string, string> = {
  MTN: "bg-mtn",
  AIRTEL: "bg-airtel",
  GLO: "bg-glo",
  NINEMOBILE: "bg-ninemobile",
};

export function carrierDotClass(code: string | null): string | null {
  return (code && CARRIER_DOT[code]) || null;
}

/** Icon for a transaction tile. Carrier identity is shown as a small dot. */
export function txIcon(tx: DashboardTx): IconName {
  if (isCreditTx(tx)) return "arrow-down-left";
  if (tx.service === "WALLET_TRANSFER") return "arrow-up-right";
  if (tx.service === "ELECTRICITY") return "bolt";
  if (tx.service === "CABLE") return "tv";
  if (tx.service === "EXAM_PIN") return "cap";
  if (tx.service === "IDENTITY") return "id-card";
  if (tx.service === "AIRTIME") return "phone";
  if (tx.service === "DATA") return "data";
  return "receipt";
}

export function formatShortTxTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" }) ===
    now.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" });
  const timeStr = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  if (sameDay) return `Today · ${timeStr}`;
  const dateStr = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
  }).format(d);
  return `${dateStr} · ${timeStr}`;
}

export function maskShortNumber(value: string | null): string {
  if (!value) return "Saved number";
  const digits = value.replace(/\s+/g, "");
  if (digits.length <= 8) return digits;
  return `${digits.slice(0, 4)}…${digits.slice(-4)}`;
}

/** Smooth SVG path for sparklines from an array of numbers */
export function buildSparklineSvg(
  points: number[],
  width: number,
  height: number
): { line: string; area: string; lastX: number; lastY: number } {
  const vals = points.length >= 2 ? points : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(...vals, 1);
  const hasActivity = vals.some((v) => v > 0);
  const padX = 4;
  const padTop = 6;
  const padBottom = 5;
  const usableW = width - padX * 2;
  const usableH = height - padTop - padBottom;

  const coords = vals.map((v, i) => {
    const x = padX + (i / (vals.length - 1)) * usableW;
    const ratio = hasActivity ? v / max : 0.15 + (i / (vals.length - 1)) * 0.1;
    const y = padTop + (1 - ratio) * usableH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const;
  });

  let line = `M ${coords[0]![0]} ${coords[0]![1]}`;
  for (let i = 1; i < coords.length; i += 1) {
    const [x0, y0] = coords[i - 1]!;
    const [x1, y1] = coords[i]!;
    const cx = Number(((x0 + x1) / 2).toFixed(1));
    line += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }

  const last = coords[coords.length - 1]!;
  const area = `${line} L ${last[0]} ${height - 1} L ${coords[0]![0]} ${height - 1} Z`;
  return { line, area, lastX: last[0], lastY: last[1] };
}
