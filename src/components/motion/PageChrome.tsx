"use client";

import { cn } from "@/lib/cn";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import type { ReactNode } from "react";

/** Consistent outer padding for app pages (mobile + desktop) */
export function PageShell({
  children,
  className,
  wide,
  motionCascade = true,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
  motionCascade?: boolean;
}) {
  return (
    <div
      data-motion-cascade={motionCascade ? "" : undefined}
      className={cn(
        "w-full px-3.5 py-4 sm:px-6 sm:py-6",
        wide ? "lg:px-8 lg:py-8 xl:px-10" : "lg:px-8 lg:py-8 xl:px-10",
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
  // Preserve order references like DG-123456 or alphanumeric codes
  if (/^[A-Z0-9_-]{6,}$/.test(trimmed) && /\d/.test(trimmed)) return trimmed;
  if (trimmed === trimmed.toUpperCase() && /[A-Z]{3}/.test(trimmed)) {
    const stripped = trimmed.replace(/\.$/, "");
    return stripped
      .toLowerCase()
      .replace(/(^|\s|\/|-)([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`)
      .replace(/\bTv\b/g, "TV")
      .replace(/\bApi\b/g, "API")
      .replace(/\bPin\b/g, "PIN")
      .replace(/\bPins\b/g, "PINs")
      .replace(/\bVtu\b/g, "VTU")
      .replace(/\bKyc\b/g, "KYC");
  }
  return trimmed;
}

/** Premium page header — Option A / Desktop v2 typography */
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
      data-motion-static
      className={cn(
        "mb-5 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:items-end lg:justify-between lg:gap-4",
        className
      )}
    >
      <div className="min-w-0">
        {kicker && (
          <HeroEnter delay={0}>
            <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.15em] text-green">
              {kicker}
            </p>
          </HeroEnter>
        )}
        <HeroEnter delay={50}>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink lg:text-[32px]">
            {cleanHeading(title)}
          </h1>
        </HeroEnter>
        {description && (
          <HeroEnter delay={100}>
            <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-ink/55 lg:text-sm">
              {description}
            </p>
          </HeroEnter>
        )}
      </div>
      {actions && (
        <HeroEnter delay={130}>
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        </HeroEnter>
      )}
    </div>
  );
}

/** Mobile-style compact header — modern fintech typography */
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
      data-motion-static
      className={cn("flex items-end justify-between gap-3", className)}
    >
      <div className="min-w-0">
        {kicker && (
          <HeroEnter delay={0}>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green">
              {kicker}
            </p>
          </HeroEnter>
        )}
        <HeroEnter delay={40}>
          <h1 className="mt-0.5 text-[24px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {cleanHeading(title)}
          </h1>
        </HeroEnter>
      </div>
      {trailing && (
        <HeroEnter delay={70}>
          <div className="shrink-0">{trailing}</div>
        </HeroEnter>
      )}
    </div>
  );
}

/** Staggered content block */
export function MotionBlock({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <Reveal delay={delay} className={className}>
      {children}
    </Reveal>
  );
}

/** Stack of blocks with automatic stagger */
export function MotionStack({
  children,
  className,
  step = 70,
  start = 80,
}: {
  children: ReactNode[];
  className?: string;
  step?: number;
  start?: number;
}) {
  return (
    <div className={cn("space-y-4 lg:space-y-5", className)}>
      {children.map((child, i) => (
        <Reveal key={i} delay={start + i * step}>
          {child}
        </Reveal>
      ))}
    </div>
  );
}
