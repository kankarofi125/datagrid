"use client";

import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";

export type IdentifierMode = "phone" | "email";

type Props = {
  value: IdentifierMode;
  onChange: (mode: IdentifierMode) => void;
  disabled?: boolean;
  className?: string;
};

/** Phone or email. */
export function IdentifierToggle({ value, onChange, disabled, className }: Props) {
  return (
    <div role="tablist" aria-label="Sign in with" className={cn("segmented bg-well-2", disabled && "opacity-50", className)}>
      {(["phone", "email"] as const).map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          disabled={disabled}
          onClick={() => onChange(id)}
          className="min-h-11! px-5!"
        >
          <Icon name={id === "phone" ? "phone" : "mail"} size={16} />
          {id === "phone" ? "Phone" : "Email"}
        </button>
      ))}
    </div>
  );
}
