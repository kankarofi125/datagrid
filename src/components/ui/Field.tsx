import type { LabelHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

/** Shared label / message / control styling for Input, Select, Picker and DigitField. */
export const FIELD_LABEL_CLASS = "text-[13px] font-medium leading-5 text-ink";

export const FIELD_CONTROL_CLASS =
  "border border-line-strong bg-card text-ink outline-none transition-[border-color,box-shadow] duration-150 hover:border-navy/35 focus:border-navy focus:outline-none focus:ring-3 focus:ring-steel-light/40 disabled:bg-well disabled:opacity-60";

// Important: must beat the border colours in FIELD_CONTROL_CLASS (cn does not merge).
export const FIELD_ERROR_CLASS = "border-danger! focus:ring-danger/20!";

export function FieldLabel({
  className,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn(FIELD_LABEL_CLASS, className)} {...props} />;
}

export function FieldMessage({
  id,
  error,
  hint,
}: {
  id?: string;
  error?: string;
  hint?: string;
}) {
  if (error) {
    return (
      <p id={id} className="flex items-start gap-1.5 text-[13px] leading-5 text-danger" role="alert">
        <Icon name="alert" size={15} className="mt-0.5" />
        <span className="min-w-0">{error}</span>
      </p>
    );
  }
  if (!hint) return null;
  return (
    <p id={id} className="text-xs leading-5 text-ink/65">
      {hint}
    </p>
  );
}
