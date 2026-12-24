"use client";

import { useBalanceHidden } from "@/hooks/useBalanceHidden";
import { SettingLine, Switch } from "@/components/settings/SettingsUI";

export function HideBalanceToggle() {
  const { hidden, toggle } = useBalanceHidden();

  return (
    <SettingLine
      icon={hidden ? "eye-off" : "eye"}
      title="Hide balance"
      description="Masks your wallet balance on this device."
      trailing={<Switch checked={hidden} label="Hide balance" onClick={toggle} />}
    />
  );
}
