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

/** Phone | Email pill switch with a sliding thumb; 44px tap targets. */
export function IdentifierToggle({
  value,
  onChange,
  disabled,
  className,
}: Props) {
  return (
    <div
      role="tablist"
      aria-label="Sign in with"
      className={cn(
        "relative grid w-full max-w-[248px] grid-cols-2 rounded-full bg-ink/[0.06] p-1",
        disabled && "opacity-50",
        className
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-navy shadow-soft transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
          value === "email" && "translate-x-full"
        )}
      />
      {(
        [
          { id: "phone" as const, label: "Phone" },
          { id: "email" as const, label: "Email" },
        ] as const
      ).map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={value === opt.id}
          disabled={disabled}
          onClick={() => onChange(opt.id)}
          className={cn(
            "relative flex min-h-11 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition-colors",
            value === opt.id ? "text-white" : "text-ink/70 hover:text-ink"
          )}
        >
          <Icon name={opt.id === "phone" ? "phone" : "mail"} size={16} />
          {opt.label}
        </button>
      ))}
    </div>
  );
}
