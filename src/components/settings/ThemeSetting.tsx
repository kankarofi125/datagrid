import { SettingLine } from "@/components/settings/SettingsUI";
import { ThemePicker } from "@/components/theme/ThemeControls";

export function ThemeSetting() {
  return (
    <div className="space-y-3">
      <SettingLine title="Appearance" />
      <ThemePicker className="flex w-full [&>button]:min-h-11" />
    </div>
  );
}
