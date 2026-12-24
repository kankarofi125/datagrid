"use client";

import { useEffect, useId, useRef, type InputHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { hasTouchKeyboard } from "@/lib/touch-keyboard";

/**
 * A tall tile of a field: leading icon, and a label that rests as the placeholder and
 * lifts on focus or once there is a value (typed or autofilled).
 * `autoFocus` is for computers: on a phone the keyboard waits for a tap.
 */
export function AuthField({
  label,
  icon,
  hint,
  error,
  id,
  className,
  placeholder,
  autoFocus,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon: IconName;
  hint?: string;
  error?: string;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  const noteId = `${inputId}-note`;
  const note = error || hint;
  const lifted = "-translate-y-[13px] scale-75";
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus && !hasTouchKeyboard()) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <div className="w-full text-left">
      <div
        className={cn(
          "relative h-16 rounded-[18px] border-2 bg-card transition-colors has-[:disabled]:opacity-55",
          error ? "border-danger" : "border-transparent focus-within:border-forest"
        )}
      >
        <input
          {...props}
          ref={inputRef}
          id={inputId}
          placeholder={placeholder || " "}
          aria-invalid={error ? true : invalid}
          aria-describedby={cn(describedBy, note && noteId) || undefined}
          className={cn(
            "peer h-full w-full appearance-none rounded-[16px] border-0 bg-transparent pb-0.5 pl-13 pr-4 pt-5 text-[17px] font-semibold text-ink outline-none focus:outline-none focus-visible:outline-none",
            "placeholder:font-normal placeholder:text-transparent focus:placeholder:text-ink/45",
            "autofill:[transition:background-color_100000s_ease-in-out]",
            className
          )}
        />
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute left-4.5 top-1/2 -translate-y-1/2 transition-colors peer-focus:text-ink",
            error ? "text-danger" : "text-moss"
          )}
        >
          <Icon name={icon} size={20} />
        </span>
        <label
          htmlFor={inputId}
          className={cn(
            "pointer-events-none absolute left-13 top-[18px] max-w-[calc(100%-4.25rem)] origin-left truncate text-base leading-6 transition-transform duration-200 motion-reduce:transition-none",
            "peer-focus:-translate-y-[13px] peer-focus:scale-75",
            "peer-[:not(:placeholder-shown)]:-translate-y-[13px] peer-[:not(:placeholder-shown)]:scale-75",
            "peer-autofill:-translate-y-[13px] peer-autofill:scale-75",
            // A date or time input always draws its own mask, so never rest on it.
            /^(date|time|month|week|datetime-local)$/.test(props.type ?? "") && lifted,
            error ? "text-danger" : "text-ink/65"
          )}
        >
          {label}
        </label>
      </div>
      {note && (
        <p
          id={noteId}
          role={error ? "alert" : undefined}
          className={cn(
            "mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed",
            error ? "font-medium text-danger" : "text-ink/65"
          )}
        >
          {error && <Icon name="alert" size={14} className="mt-0.5" />}
          {note}
        </p>
      )}
    </div>
  );
}
