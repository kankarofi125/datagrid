"use client";

import { useSyncExternalStore } from "react";
import {
  isHapticsEnabled,
  setHapticsEnabled,
  subscribeHapticsPreference,
  triggerHaptic,
} from "@/lib/haptics";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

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
    <SettingLine
      title="Haptic feedback"
      description="Vibrates on keys and payments, on supported phones."
      trailing={
        <Switch checked={enabled} label="Haptic feedback" haptic="none" onClick={toggle} />
      }
    />
  );
}
