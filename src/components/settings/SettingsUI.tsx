"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";
import { triggerHaptic } from "@/lib/haptics";

export function useCopy() {
  const [copied, setCopied] = useState(false);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      triggerHaptic("success");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }
  return { copied, copy };
}

export function CopyButton({
  value,
  label,
  className,
}: {
  value: string;
  /** Accessible name, e.g. "Copy account number". */
  label: string;
  className?: string;
}) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      aria-label={label}
      className={cn(
        "pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-line-strong bg-card px-3 text-[13px] font-semibold text-ink hover:bg-well",
        className
      )}
    >
      <Icon name={copied ? "check" : "copy"} size={16} className={copied ? "pop text-success [--i:0]" : undefined} />
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

export function Switch({
  checked,
  label,
  onClick,
  disabled,
  busy,
  haptic,
}: {
  checked: boolean;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  haptic?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={disabled}
      data-haptic={haptic}
      onClick={onClick}
      className="group grid h-11 w-12 shrink-0 place-items-center rounded-full disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "relative block h-7 w-12 rounded-full transition-colors duration-200",
          checked ? "bg-success" : "bg-line-strong"
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-paper shadow-soft transition-transform duration-200 motion-reduce:transition-none",
            checked && "translate-x-5"
          )}
        />
      </span>
    </button>
  );
}

/** Icon tile + title + supporting line + control. */
export function SettingLine({
  icon,
  title,
  description,
  trailing,
  className,
}: {
  icon: IconName;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-11 items-center gap-3", className)}>
      <span className="icon-tile shrink-0">
        <Icon name={icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-ink/65">{description}</p>
        )}
      </div>
      {trailing}
    </div>
  );
}

/** Navigable row of a grouped list (link or button). */
export function NavRow({
  icon,
  label,
  trailing,
  href,
  onClick,
}: {
  icon: IconName;
  label: string;
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="icon-tile shrink-0">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium text-ink">{label}</span>
      {trailing && <span className="shrink-0 text-xs font-medium text-ink/60">{trailing}</span>}
      <Icon name="chevron-right" size={16} className="shrink-0 text-ink/40" />
    </>
  );
  return href ? (
    <Link href={href} data-haptic="navigation" className="list-row w-full px-3.5">
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} data-haptic="selection" className="list-row w-full px-3.5 text-left">
      {body}
    </button>
  );
}

export function Pill({ tone, children }: { tone: "success" | "warning" | "info"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        tone === "success" && "bg-success-soft text-success",
        tone === "warning" && "bg-warning-soft text-warning",
        tone === "info" && "bg-info-soft text-info"
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
