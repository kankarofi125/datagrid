"use client";

import { useSyncExternalStore } from "react";
import {
  isHapticsEnabled,
  setHapticsEnabled,
  subscribeHapticsPreference,
  triggerHaptic,
} from "@/lib/haptics";

export function HapticsToggle() {
  const enabled = useSyncExternalStore(
    subscribeHapticsPreference,
    isHapticsEnabled,
    () => true
  );

  function toggle() {
    const next = !enabled;
    setHapticsEnabled(next);
    if (next) {
      triggerHaptic("selection", { force: true });
    }
  }

  return (
    <div className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono-num text-[10px] tracking-widest text-ink/45">
            HAPTIC FEEDBACK
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Subtle tactile taps on keypad digits, navigation, and confirmed payments on supported phones.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle haptic feedback"
          data-haptic="none"
          onClick={toggle}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${
            enabled ? "bg-green" : "bg-ink/20"
          }`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-paper transition ${
              enabled ? "left-7" : "left-1"
            }`}
          />
        </button>
      </div>
    </div>
  );
}
