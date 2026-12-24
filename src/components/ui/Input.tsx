"use client";

import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { FIELD_CONTROL_CLASS, FIELD_ERROR_CLASS, FieldLabel, FieldMessage } from "@/components/ui/Field";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  fieldSize?: "xs" | "sm" | "md";
  wrapperClassName?: string;
};

/** Branded text field with automatic label & description wiring. */
export function Input({
  className,
  wrapperClassName,
  label,
  hint,
  error,
  mono,
  fieldSize = "md",
  id,
  "aria-describedby": describedByProp,
  ...props
}: Props) {
  const autoId = useId();
  const inputId = id || props.name || autoId;
  const messageId = error || hint ? `${inputId}-msg` : undefined;
  const describedBy =
    [describedByProp, messageId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wrapperClassName)}>
      {label && (
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          "w-full rounded-control placeholder:text-ink/40",
          FIELD_CONTROL_CLASS,
          fieldSize === "xs" && "h-9 px-2.5 text-base lg:text-sm",
          fieldSize === "sm" && "h-10 px-3 text-base lg:text-sm",
          fieldSize === "md" && "h-12 px-3.5 text-base",
          mono && "num",
          error && FIELD_ERROR_CLASS,
          className
        )}
        {...props}
      />
      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}
