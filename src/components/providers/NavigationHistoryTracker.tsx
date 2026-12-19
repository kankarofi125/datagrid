"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { recordNavigationPath } from "@/lib/navigation-history";

/**
 * Mounted once in RootLayout to keep an accurate in-session route trail
 * for BackButton across Next.js 16 App Router navigations.
 */
export function NavigationHistoryTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    recordNavigationPath(`${window.location.pathname}${window.location.search}`);
  }, [pathname]);

  return null;
}
