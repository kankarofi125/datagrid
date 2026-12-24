import { SettingLine } from "@/components/settings/SettingsUI";
import { ThemePicker } from "@/components/theme/ThemeControls";

export function ThemeSetting() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <SettingLine
        icon="contrast"
        title="Appearance"
        description="Light, dark, or the same as this device."
        className="min-w-[15rem] flex-1"
      />
      <ThemePicker className="flex w-full sm:w-auto" />
    </div>
  );
}
