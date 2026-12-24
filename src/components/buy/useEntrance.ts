"use client";

import { useEffect, useState } from "react";

/**
 * True while the content named by `key` is arriving. Afterwards it is false, so a
 * refresh, typing or "show all" does not replay the entrance. An empty key means
 * nothing to show yet; `first: false` leaves the first content to its parent's entrance.
 */
export function useEntrance(key: string, { first = true }: { first?: boolean } = {}) {
  const [settled, setSettled] = useState<string | null>(first ? "" : null);
  if (settled === null && key) setSettled(key);

  useEffect(() => {
    if (!key || settled === null || key === settled) return;
    const timer = window.setTimeout(() => setSettled(key), 800);
    return () => window.clearTimeout(timer);
  }, [key, settled]);

  return Boolean(key) && settled !== null && key !== settled;
}
