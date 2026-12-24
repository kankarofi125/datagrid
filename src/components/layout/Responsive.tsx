"use client";

import { cn } from "@/lib/cn";

/**
 * Render dedicated mobile vs desktop UIs without JS media queries.
 * Mobile: default · Desktop: lg+ (1024px)
 */
export function MobileOnly({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mobile-density lg:hidden", className)}>
      {children}
    </div>
  );
}

export function DesktopOnly({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("hidden lg:block", className)}>
      {children}
    </div>
  );
}
