"use client";

import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { FIELD_CONTROL_CLASS, FIELD_ERROR_CLASS, FieldLabel, FieldMessage } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  fieldSize?: "sm" | "md";
  wrapperClassName?: string;
};

/**
 * Branded dropdown.
 * Keeps 16px value text on phones/tablets (stops iOS auto-zoom on focus).
 */
export function Select({
  className,
  wrapperClassName,
  label,
  hint,
  error,
  mono,
  fieldSize = "md",
  id,
  children,
  ...props
}: Props) {
  const selectId = id || props.name;
  const compact = fieldSize === "sm";
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wrapperClassName)}>
      {label && (
        <FieldLabel htmlFor={selectId}>{label}</FieldLabel>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={cn(
            "w-full appearance-none rounded-control py-0",
            FIELD_CONTROL_CLASS,
            compact ? "h-10 pl-3 pr-9 text-base lg:text-sm" : "h-12 pl-3.5 pr-11 text-base font-medium",
            mono && "num",
            error && FIELD_ERROR_CLASS,
            className
          )}
          {...props}
        >
          {children}
        </select>
        <Icon
          name="chevron-down"
          size={compact ? 16 : 18}
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink/60",
            compact ? "right-2.5" : "right-3.5"
          )}
        />
      </div>
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}
