import type { NetworkCode } from "@/lib/phone";
import { NETWORK_COLORS } from "@/lib/phone";
import { formatServiceLabel } from "@/components/ui/StatusBadge";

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
  createdAt: string;
};

export type DashboardQuickPlan = {
  id: string;
  networkCode: NetworkCode;
  name: string;
  type: string;
  validityDays: number;
  retailPrice: number;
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
  quickPlans: DashboardQuickPlan[];
  beneficiaries: DashboardBeneficiary[];
  spend: DashboardSpendSummary;
};

export const FALLBACK_NETWORKS: DashboardNetwork[] = [
  { code: "MTN", name: "MTN", status: "OPERATIONAL", uptimePct: 99.7 },
  { code: "AIRTEL", name: "Airtel", status: "OPERATIONAL", uptimePct: 99.6 },
  { code: "GLO", name: "Glo", status: "OPERATIONAL", uptimePct: 99.4 },
  { code: "NINEMOBILE", name: "9mobile", status: "OPERATIONAL", uptimePct: 99.2 },
];

export function repeatHref(tx: DashboardTx): string {
  if (tx.service === "DATA") {
    return `/services?service=data&phone=${encodeURIComponent(tx.phone || "")}&planId=${encodeURIComponent(tx.planId || "")}`;
  }
  if (tx.service === "AIRTIME") {
    return `/services?service=airtime&phone=${encodeURIComponent(tx.phone || "")}&amount=${tx.amount}`;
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

export function txTitle(tx: DashboardTx): string {
  if (tx.service === "DATA") {
    if (tx.planName) {
      const net = tx.networkCode && !tx.planName.toUpperCase().includes(tx.networkCode)
        ? `${tx.networkCode} `
        : "";
      return `${net}${tx.planName}`;
    }
    return tx.networkCode ? `${tx.networkCode} Data` : "Data Bundle";
  }
  if (tx.service === "AIRTIME") {
    return tx.networkCode ? `${tx.networkCode} Airtime` : "Airtime Top-Up";
  }
  if (tx.service === "WALLET_FUND") return "Wallet Deposit";
  if (tx.service === "WALLET_TRANSFER") {
    return tx.customerName ? `Transfer · ${tx.customerName}` : "Wallet Transfer";
  }
  if (tx.service === "ELECTRICITY") return "Electricity Token";
  if (tx.service === "CABLE") return "Cable TV Renewal";
  if (tx.service === "EXAM_PIN") return "Exam Result PIN";
  if (tx.service === "IDENTITY") return tx.planName || "Identity Verification";
  if (tx.service === "COMMISSION_PAYOUT") return "Referral Payout";
  return formatServiceLabel(tx.service);
}

export function txSubtitle(tx: DashboardTx): string {
  if (tx.phone) return tx.phone;
  if (tx.meterNumber) return `Meter ${tx.meterNumber}`;
  if (tx.smartCardNumber) return `IUC ${tx.smartCardNumber}`;
  if (tx.service === "WALLET_FUND") return "Instant funding";
  return tx.orderRef;
}

export function txDotColor(tx: DashboardTx): string {
  const net = tx.networkCode as NetworkCode | null;
  if (net && NETWORK_COLORS[net]) return NETWORK_COLORS[net];
  if (tx.service === "ELECTRICITY") return "#f2a63d";
  if (tx.service === "WALLET_FUND" || tx.service === "COMMISSION_PAYOUT") return "#168653";
  return "#0b4a33";
}

export function txBadge(tx: DashboardTx): {
  label: string;
  bg: string;
  color: string;
} {
  if (tx.service === "WALLET_FUND" || tx.service === "COMMISSION_PAYOUT" || tx.service === "REFUND") {
    return { label: "↙", bg: "#e6f6ee", color: "#168653" };
  }
  if (tx.service === "WALLET_TRANSFER") {
    return { label: "↗", bg: "#eef2f0", color: "#0b4a33" };
  }
  if (tx.service === "ELECTRICITY") {
    return { label: "⚡", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (tx.service === "CABLE") {
    return { label: "TV", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (tx.service === "EXAM_PIN") {
    return { label: "PIN", bg: "#f4f3ee", color: "#0d1f18" };
  }
  if (tx.networkCode === "MTN") {
    return { label: "MTN", bg: "#fef3c7", color: "#92400e" };
  }
  if (tx.networkCode === "AIRTEL") {
    return { label: "AIR", bg: "#fee2e2", color: "#b91c1c" };
  }
  if (tx.networkCode === "GLO") {
    return { label: "GLO", bg: "#dcfce7", color: "#166534" };
  }
  if (tx.networkCode === "NINEMOBILE") {
    return { label: "9M", bg: "#e6f6ee", color: "#0b4a33" };
  }
  return { label: "DG", bg: "#f4f3ee", color: "#0d1f18" };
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
  if (!value) return "Saved line";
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
