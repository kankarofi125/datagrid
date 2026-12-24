"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSecondsLeft } from "@/hooks/useSecondsLeft";
import type { PinProblem } from "@/lib/pin-feedback";

/*
 * The lock this tab ran into. A payment forgets its refusal when it is closed, but the
 * account stays locked, so the next one shows the clock at once. Only for show: the
 * server decides, and a page that is loaded again starts without it.
 */
let knownLock: PinProblem | null = null;
const watchers = new Set<() => void>();

function setKnownLock(lock: PinProblem | null) {
  knownLock = lock;
  watchers.forEach((tell) => tell());
}

function watch(tell: () => void) {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}

/** A new PIN was saved, which opens the account. */
export const forgetLock = () => setKnownLock(null);

/** What to show about the last PIN: why this request was refused, or a lock from an earlier one. */
export function usePinRefusal(problem: PinProblem | null) {
  const known = useSyncExternalStore(watch, () => knownLock, () => null);
  const refusal = problem ?? known;
  const seconds = useSecondsLeft(refusal?.lockedUntil);
  // A lock that has run out is no longer a problem.
  const current = refusal?.lockedUntil && !seconds ? null : refusal;

  useEffect(() => {
    if (problem?.lockedUntil) setKnownLock(problem);
  }, [problem]);

  return {
    current,
    seconds,
    locked: Boolean(current?.lockedUntil),
    lastTry: current?.attemptsLeft === 1,
  };
}
