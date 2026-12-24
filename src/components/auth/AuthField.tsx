"use client";

import { useEffect, useId, useRef, type InputHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { hasTouchKeyboard } from "@/lib/touch-keyboard";

/**
 * Underline field: leading icon, and a label that rests as the placeholder and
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
      <div className="relative h-[58px] has-[:disabled]:opacity-55">
        <input
          {...props}
          ref={inputRef}
          id={inputId}
          placeholder={placeholder || " "}
          aria-invalid={error ? true : invalid}
          aria-describedby={cn(describedBy, note && noteId) || undefined}
          className={cn(
            "peer h-full w-full appearance-none rounded-none border-0 bg-transparent pb-0.5 pl-9 pr-1 pt-5 text-base font-medium text-ink caret-brand outline-none focus:outline-none focus-visible:outline-none",
            "placeholder:font-normal placeholder:text-transparent focus:placeholder:text-ink/45",
            "autofill:[transition:background-color_100000s_ease-in-out]",
            className
          )}
        />
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 transition-colors peer-focus:text-brand",
            error ? "text-danger" : "text-steel"
          )}
        >
          <Icon name={icon} size={20} />
        </span>
        <label
          htmlFor={inputId}
          className={cn(
            "pointer-events-none absolute left-9 top-[17px] max-w-[calc(100%-2.25rem)] origin-left truncate text-base leading-6 transition-transform duration-200 motion-reduce:transition-none",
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
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 h-px",
            error ? "bg-danger" : "bg-line-strong"
          )}
        />
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 ease-out peer-focus:scale-x-100 motion-reduce:transition-none",
            error ? "bg-danger" : "bg-ink"
          )}
        />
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
