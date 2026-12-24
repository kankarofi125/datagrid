import { cn } from "@/lib/cn";

type Tone = "success" | "warning" | "danger" | "waiting" | "neutral";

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
  PROCESSING: "waiting",
  PENDING: "waiting",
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
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  /** Blue, so that waiting never looks like the amber "press this". */
  waiting: "bg-info-soft text-info",
  neutral: "bg-well text-ink/72",
};

/** "IN_PROGRESS" → "In progress" */
function sentenceCase(key: string): string {
  const words = key.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatServiceLabel(service: string): string {
  const map: Record<string, string> = {
    DATA: "Data",
    AIRTIME: "Airtime",
    ELECTRICITY: "Electricity",
    CABLE: "Cable TV",
    EXAM_PIN: "Exam PIN",
    IDENTITY: "Identity",
    WALLET_FUND: "Wallet funding",
    WALLET_TRANSFER: "Transfer",
    COMMISSION_PAYOUT: "Commission",
    MANUAL_CREDIT: "Manual credit",
  };
  return (
    map[service] ||
    service
      .replace(/_/g, " ")
      .toLowerCase()
      .replace(/^\w/, (c) => c.toUpperCase())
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
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg font-semibold",
        size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        TONE_CLASSES[tone],
        className
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 shrink-0 rounded-[2px] bg-current", pulse && "pulse-dot")}
        aria-hidden
      />
      <span>{label || sentenceCase(key)}</span>
    </span>
  );
}
