"use client";

import { useLowData } from "@/hooks/useLowData";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

export function LowDataToggle() {
  const { lowData, toggle } = useLowData();

  return (
    <SettingLine
      title="Low data mode"
      description="Skips heavy images and video."
      trailing={<Switch checked={lowData} label="Low data mode" onClick={() => toggle()} />}
    />
  );
}
