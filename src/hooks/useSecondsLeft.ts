"use client";

import { useSyncExternalStore } from "react";

const everyQuarterSecond = (notify: () => void) => {
  const id = window.setInterval(notify, 250);
  return () => window.clearInterval(id);
};
const never = () => () => {};

/** Whole seconds until a moment (ms since 1970). 0 without one, and once it has passed. */
export function useSecondsLeft(until: number | null | undefined): number {
  const left = () => (until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0);
  return useSyncExternalStore(until ? everyQuarterSecond : never, left, () => 0);
}
