export type HapticKind =
  | "selection"
  | "tap"
  | "key"
  | "navigation"
  | "success"
  | "error";

/**
 * Calibrated single-pulse and motor-settled waveforms for mobile LRA & ERM actuators.
 * Multi-pulse gaps stay >= 60ms so the actuator cleanly stops between pulses
 * instead of blurring into a muddy rattle.
 */
const PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 6,
  navigation: 8,
  tap: 10,
  key: 10,
  success: [10, 65, 16],
  error: [18, 65, 22],
};

const COOLDOWN_MS: Record<HapticKind, number> = {
  selection: 45,
  navigation: 45,
  tap: 45,
  key: 20,
  success: 0,
  error: 0,
};

const STORAGE_KEY = "dg_haptics_enabled";
const CHANGE_EVENT = "dg-haptics-pref-change";

let lastFiredAt = 0;

export function supportsHaptics(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.vibrate === "function"
  );
}

export function isHapticsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* ignore storage errors in restricted contexts */
  }
}

export function subscribeHapticsPreference(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export function triggerHaptic(
  kind: HapticKind = "tap",
  opts?: { force?: boolean }
) {
  if (
    typeof window === "undefined" ||
    typeof navigator === "undefined" ||
    typeof navigator.vibrate !== "function" ||
    document.visibilityState !== "visible" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  if (!opts?.force && !isHapticsEnabled()) {
    return;
  }

  const now = performance.now();
  const minGap = COOLDOWN_MS[kind];
  if (minGap > 0 && now - lastFiredAt < minGap) {
    return;
  }
  lastFiredAt = now;

  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // Vibration is an optional enhancement and may be blocked by the browser.
  }
}
