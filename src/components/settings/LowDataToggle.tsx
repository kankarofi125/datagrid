"use client";

import { useLowData } from "@/hooks/useLowData";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

export function LowDataToggle() {
  const { lowData, toggle } = useLowData();

  return (
    <SettingLine
      icon="signal"
      title="Low data mode"
      description="Skips heavy images and video. Better on 2G and 3G."
      trailing={<Switch checked={lowData} label="Low data mode" onClick={() => toggle()} />}
    />
  );
}
