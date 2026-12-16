"use client";

import { useId, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
  mono?: boolean;
  fieldSize?: "xs" | "sm" | "md";
  wrapperClassName?: string;
};

/** Branded DataGrid text field with automatic label & description wiring. */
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
        <label
          htmlFor={inputId}
          className="font-mono-num flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-ink/75 sm:text-[11px]"
        >
          <span
            className="inline-block h-3 w-0.5 rounded-full bg-green"
            aria-hidden
          />
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={cn(
          "w-full border border-line bg-white text-ink shadow-[0_1px_0_rgba(14,33,26,.02)] transition-[border-color,box-shadow,background-color] duration-150",
          fieldSize === "xs" &&
            "h-9 rounded-lg px-2.5 text-base lg:text-sm",
          fieldSize === "sm" &&
            "h-10 rounded-xl px-3 text-base lg:text-sm",
          fieldSize === "md" &&
            "h-12 rounded-xl px-3.5 text-base",
          "placeholder:text-ink/35 hover:border-ink/25",
          "outline-none ring-0",
          "focus:border-green focus:outline-none focus:ring-2 focus:ring-green/15",
          mono && "font-mono-num tracking-wide",
          error &&
            "border-danger hover:border-danger focus:border-danger focus:ring-danger/15",
          className
        )}
        {...props}
      />
      {error ? (
        <p id={messageId} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="font-mono-num text-[11px] text-ink/55">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
