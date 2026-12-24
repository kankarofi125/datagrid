"use client";

import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

/** Consistent outer padding for app pages (mobile + desktop) */
export function PageShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-full px-3.5 py-4 sm:px-6 sm:py-6",
        "lg:px-8 lg:py-8 xl:px-10",
        className
      )}
    >
      {children}
    </div>
  );
}

/** Format legacy UPPERCASE. titles into clean modern fintech headings while preserving mixed-case & refs */
function cleanHeading(raw: string): string {
  const trimmed = raw.trim();
  // Preserve order references like DG-DEMO-100000 or alphanumeric codes
  if (/^[A-Z0-9_-]{6,}$/.test(trimmed) && /\d/.test(trimmed)) return trimmed;
  if (trimmed === trimmed.toUpperCase() && /[A-Z]{3}/.test(trimmed)) {
    const lower = trimmed.replace(/\.$/, "").toLowerCase();
    return (lower.charAt(0).toUpperCase() + lower.slice(1))
      .replace(/\btv\b/gi, "TV")
      .replace(/\bapi\b/gi, "API")
      .replace(/\bpin\b/gi, "PIN")
      .replace(/\bpins\b/gi, "PINs")
      .replace(/\bvtu\b/gi, "VTU")
      .replace(/\bkyc\b/gi, "KYC");
  }
  return trimmed;
}

/** Page header: optional eyebrow, 24/28px title, description and actions. */
export function MotionPageHeader({
  kicker,
  title,
  description,
  actions,
  className,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:items-end lg:justify-between lg:gap-4",
        className
      )}
    >
      <div className="min-w-0">
        {kicker && <p className="eyebrow mb-1.5">{kicker}</p>}
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink lg:text-[28px]">
          {cleanHeading(title)}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink/65">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

/** Compact header for mobile */
export function MotionMobileHeader({
  kicker,
  title,
  trailing,
  className,
}: {
  kicker?: string;
  title: string;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-end justify-between gap-3", className)}
    >
      <div className="min-w-0">
        {kicker && <p className="eyebrow mb-1">{kicker}</p>}
        <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink">
          {cleanHeading(title)}
        </h1>
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}
