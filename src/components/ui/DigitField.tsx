"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";
import { FIELD_CONTROL_CLASS, FIELD_ERROR_CLASS, FIELD_LABEL_CLASS, FieldLabel, FieldMessage } from "@/components/ui/Field";
import { useDigitBoxes } from "@/components/ui/useDigitBoxes";

type Props = {
  label?: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  length: number;
  /** Mask filled digits (for PIN) */
  masked?: boolean;
  inputMode?: "numeric" | "tel";
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
  /** Called once when every digit is filled (typing or paste). */
  onComplete?: (value: string) => void;
  /**
   * Force single-line input (e.g. phone). Default: multi-cell boxes when
   * length is 4–8 (OTP / PIN), single field otherwise.
   */
  variant?: "auto" | "boxes" | "field";
};

/**
 * Digit entry for OTP / PIN / short codes.
 * When length is 4–8, renders one box per digit so the UI matches code length.
 * Longer values (e.g. phone) use a single field.
 */
export function DigitField({
  label,
  hint,
  error,
  value,
  onChange,
  length,
  masked = false,
  inputMode = "numeric",
  autoFocus,
  disabled,
  className,
  id: idProp,
  "aria-label": ariaLabel,
  variant = "auto",
  onComplete,
}: Props) {
  const autoId = useId();
  const id = idProp || autoId;
  const digits = value.replace(/\D/g, "").slice(0, length);
  const useBoxes =
    variant === "boxes" ||
    (variant === "auto" && length >= 4 && length <= 8 && inputMode === "numeric");

  if (useBoxes) {
    return (
      <DigitBoxes
        id={id}
        label={label}
        hint={hint}
        error={error}
        digits={digits}
        length={length}
        masked={masked}
        inputMode={inputMode}
        autoFocus={autoFocus}
        disabled={disabled}
        className={className}
        ariaLabel={ariaLabel || label || "Digit entry"}
        onChange={onChange}
        onComplete={onComplete}
      />
    );
  }

  const placeholder = Array.from({ length }, () => "_").join(" ");

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
      )}
      <input
        id={id}
        type={masked ? "password" : "text"}
        inputMode={inputMode}
        autoComplete={masked ? "off" : "one-time-code"}
        autoFocus={autoFocus}
        disabled={disabled}
        value={digits}
        maxLength={length}
        placeholder={placeholder}
        aria-label={ariaLabel || label || "Digit entry"}
        aria-invalid={Boolean(error)}
        className={cn(
          "num h-12 w-full rounded-control px-3.5 text-base tracking-[0.18em] placeholder:text-ink/25",
          FIELD_CONTROL_CLASS,
          error && FIELD_ERROR_CLASS
        )}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, length);
          onChange(next);
          if (next.length === length) onComplete?.(next);
        }}
      />
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}

function DigitBoxes({
  id,
  label,
  hint,
  error,
  digits,
  length,
  masked,
  inputMode,
  autoFocus,
  disabled,
  className,
  ariaLabel,
  onChange,
  onComplete,
}: {
  id: string;
  label?: string;
  hint?: string;
  error?: string;
  digits: string;
  length: number;
  masked: boolean;
  inputMode: "numeric" | "tel";
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
}) {
  const { boxProps } = useDigitBoxes({
    digits,
    length,
    autoFocus,
    disabled,
    onChange,
    onComplete,
  });

  // 6 OTP boxes need tighter gaps on narrow phones; 4 PIN boxes can breathe.
  const gapClass = length >= 6 ? "gap-1.5 sm:gap-2" : "gap-2 sm:gap-2.5";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <span id={`${id}-label`} className={FIELD_LABEL_CLASS}>
          {label}
        </span>
      )}
      <div
        role="group"
        aria-labelledby={label ? `${id}-label` : undefined}
        aria-label={label ? undefined : ariaLabel}
        className={cn("flex w-full justify-between", gapClass)}
      >
        {Array.from({ length }).map((_, i) => {
          const char = digits[i] || "";
          const filled = Boolean(char);
          return (
            <input
              key={`${id}-${i}`}
              {...boxProps(i)}
              id={i === 0 ? id : `${id}-${i}`}
              type="text"
              inputMode={inputMode}
              autoComplete={i === 0 && !masked ? "one-time-code" : "off"}
              autoFocus={autoFocus && i === 0}
              disabled={disabled}
              value={masked && filled ? "•" : char}
              maxLength={length}
              aria-label={`${ariaLabel}, digit ${i + 1} of ${length}`}
              aria-invalid={Boolean(error)}
              className={cn(
                // min 44px touch height; slightly taller on small phones for OTP
                // min 44px touch height; slightly taller on larger screens
                "num h-12 min-h-12 min-w-0 flex-1 rounded-control text-center text-lg font-semibold sm:h-[3.25rem]",
                FIELD_CONTROL_CLASS,
                filled && "border-navy/45",
                error && FIELD_ERROR_CLASS
              )}
            />
          );
        })}
      </div>
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}
