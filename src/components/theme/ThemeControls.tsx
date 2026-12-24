"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";
import {
  isDark,
  onThemeChange,
  readTheme,
  setTheme,
  watchTheme,
  type ThemeChoice,
} from "@/lib/theme";

/** Mounted once in the root layout. */
export function ThemeWatcher() {
  useLayoutEffect(watchTheme, []);
  return null;
}

/** One press between light and dark, for page headers. Give it a size. */
export function ThemeButton({ className }: { className: string }) {
  const dark = useSyncExternalStore(onThemeChange, isDark, () => false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? "Use light mode" : "Use dark mode"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      className={cn("pressable grid shrink-0 place-items-center rounded-control", className)}
    >
      {/* Both are in the page and the theme picks one, so the right one shows from the first paint. */}
      <Icon name="moon" size={19} className="dark:hidden" />
      <Icon name="sun" size={19} className="hidden dark:block" />
    </button>
  );
}

const CHOICES: { id: ThemeChoice; label: string; icon: IconName }[] = [
  { id: "light", label: "Light", icon: "sun" },
  { id: "dark", label: "Dark", icon: "moon" },
  { id: "auto", label: "Device", icon: "contrast" },
];

/** Light, dark or the same as the device. */
export function ThemePicker({ className }: { className?: string }) {
  const choice = useSyncExternalStore(onThemeChange, readTheme, () => null);
  return (
    <div role="group" aria-label="Appearance" className={cn("segmented", className)}>
      {CHOICES.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={choice === item.id}
          title={item.id === "auto" ? "Same as this device" : undefined}
          onClick={() => setTheme(item.id)}
        >
          <Icon name={item.icon} size={16} />
          {item.label}
        </button>
      ))}
    </div>
  );
}
