"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";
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
        "pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control bg-well px-3.5 text-[13px] font-bold text-ink hover:bg-well-2",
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
      className="group grid h-11 w-12 shrink-0 place-items-center rounded-control disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "relative block h-7 w-12 rounded-[10px] transition-colors duration-200",
          checked ? "bg-forest" : "bg-line-strong"
        )}
      >
        <span
          className={cn(
            "absolute left-1 top-1 h-5 w-5 rounded-[7px] bg-paper transition-transform duration-200 ease-(--ease-land) motion-reduce:transition-none",
            checked && "translate-x-5"
          )}
        />
      </span>
    </button>
  );
}

/** A setting: its name, a short line if it needs one, and the control. */
export function SettingLine({
  title,
  description,
  trailing,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-11 items-center gap-3", className)}>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold tracking-[-0.01em] text-ink">{title}</p>
        {description && (
          <p className="mt-0.5 text-[13px] leading-snug text-ink/65">{description}</p>
        )}
      </div>
      {trailing}
    </div>
  );
}

/** A row that opens something (link or button). */
export function NavRow({
  label,
  trailing,
  href,
  away,
  onClick,
}: {
  label: string;
  trailing?: ReactNode;
  href?: string;
  /** On the public site, which has an address of its own: the router cannot load from it. */
  away?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="min-w-0 flex-1 text-[15px] font-bold tracking-[-0.01em] text-ink">{label}</span>
      {trailing && <span className="shrink-0 text-[13px] font-semibold text-ink/65">{trailing}</span>}
      <Icon name="chevron-right" size={16} className="shrink-0 text-ink/45" />
    </>
  );
  const className = "list-row min-h-14 w-full px-5 text-left";
  if (href && away) {
    return (
      <a href={href} data-haptic="navigation" className={className}>
        {body}
      </a>
    );
  }
  return href ? (
    <Link href={href} data-haptic="navigation" className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} data-haptic="selection" className={className}>
      {body}
    </button>
  );
}

export function Pill({ tone, children }: { tone: "success" | "warning" | "info"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold",
        tone === "success" && "bg-success-soft text-success",
        tone === "warning" && "bg-warning-soft text-warning",
        tone === "info" && "bg-info-soft text-info"
      )}
    >
      {children}
    </span>
  );
}
