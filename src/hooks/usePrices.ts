"use client";

import { useCallback, useEffect, useState } from "react";
import type { PriceList } from "@/lib/pricing/rules";

/** What this customer pays, and what is on sale. Read when the page opens and on `reload`. */
export function usePrices() {
  const [prices, setPrices] = useState<PriceList | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(
    () =>
      fetch("/api/prices")
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((list: PriceList) => {
          setPrices(list);
          setFailed(false);
        })
        .catch(() => setFailed(true)),
    []
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { prices, failed: failed && !prices, reload };
}
