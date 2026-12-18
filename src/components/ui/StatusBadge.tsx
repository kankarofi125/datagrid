import { cn } from "@/lib/cn";

type Tone = "success" | "warning" | "danger" | "neutral";

const STATUS_TONE: Record<string, Tone> = {
  DELIVERED: "success",
  APPROVED: "success",
  RESOLVED: "success",
  ACTIVE: "success",
  OPERATIONAL: "success",
  UP: "success",
  LIVE: "success",
  CONFIGURED: "success",
  HEALTHY: "success",
  ENABLED: "success",
  ROUTABLE: "success",
  PROCESSING: "warning",
  PENDING: "warning",
  OPEN: "warning",
  INVESTIGATING: "warning",
  DEGRADED: "warning",
  SIMULATE: "warning",
  FAILED: "danger",
  REJECTED: "danger",
  SUSPENDED: "danger",
  DOWN: "danger",
  UNROUTABLE: "danger",
  REFUNDED: "neutral",
  PAUSED: "neutral",
  IDLE: "neutral",
  DISABLED: "neutral",
  OFF: "neutral",
};

const TONE_CLASSES: Record<Tone, string> = {
  success: "border-green/20 bg-green/10 text-green",
  warning: "border-amber/35 bg-amber/15 text-[#7a4b06]",
  danger: "border-danger/20 bg-danger/10 text-danger",
  neutral: "border-ink/12 bg-ink/[0.05] text-ink/70",
};

const DOT_CLASSES: Record<Tone, string> = {
  success: "bg-green",
  warning: "bg-amber",
  danger: "bg-danger",
  neutral: "bg-ink/40",
};

export function formatServiceLabel(service: string): string {
  const map: Record<string, string> = {
    DATA: "Data",
    AIRTIME: "Airtime",
    ELECTRICITY: "Electricity",
    CABLE: "Cable TV",
    EXAM_PIN: "Exam Pin",
    IDENTITY: "Identity",
    WALLET_FUND: "Wallet Fund",
    WALLET_TRANSFER: "Transfer",
    COMMISSION_PAYOUT: "Commission",
    MANUAL_CREDIT: "Manual Credit",
  };
  return (
    map[service] ||
    service
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function StatusBadge({
  status,
  label,
  size = "sm",
  className,
}: {
  status: string;
  label?: string;
  size?: "xs" | "sm";
  className?: string;
}) {
  const key = (status || "").toUpperCase();
  const tone = STATUS_TONE[key] || "neutral";
  const pulse = key === "PROCESSING" || key === "PENDING";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-mono-num font-semibold uppercase tracking-[0.08em]",
        size === "xs"
          ? "px-2 py-0.5 text-[10px] lg:text-[11px]"
          : "px-2.5 py-0.5 text-[11px] lg:text-xs",
        TONE_CLASSES[tone],
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          DOT_CLASSES[tone],
          pulse && "pulse-dot"
        )}
        aria-hidden
      />
      <span>{label || key}</span>
    </span>
  );
}
