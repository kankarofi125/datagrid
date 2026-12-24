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
        "w-full px-3 pb-3 pt-1 lg:px-gutter lg:pb-gutter lg:pt-0",
        className
      )}
    >
      {children}
    </div>
  );
}
