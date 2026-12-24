"use client";

import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

export function HideBalanceToggle() {
  const { hidden, toggle } = useBalanceHidden();

  return (
    <SettingLine
      title="Hide balance"
      description="On this device."
      trailing={<Switch checked={hidden} label="Hide balance" onClick={toggle} />}
    />
  );
}
