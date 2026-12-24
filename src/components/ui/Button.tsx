"use client";

import { cn } from "@/lib/cn";
import { Spinner } from "@/components/ui/Spinner";
import { Icon } from "@/components/ui/Icon";
import Link, { type LinkProps } from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

type Variant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "soft"
  /** White button for use on navy cards. */
  | "inverse"
  /** Quiet outlined button for use on navy cards. */
  | "inverse-ghost"
  /** Deprecated alias of `secondary`. */
  | "amber";

const SECONDARY = "bg-navy text-white hover:bg-navy-3";

/** Disabled looks, per surface. Not applied while loading, which stays solid. */
const DISABLED = "disabled:bg-well disabled:text-ink/45 disabled:shadow-none";
const DISABLED_OUTLINE = `${DISABLED} disabled:border-line`;
const DISABLED_ON_NAVY = "disabled:bg-white/12 disabled:text-white/45 disabled:shadow-none";

const disabledVariants: Record<Variant, string> = {
  primary: DISABLED,
  secondary: DISABLED,
  ghost: DISABLED_OUTLINE,
  danger: DISABLED_OUTLINE,
  soft: DISABLED,
  inverse: DISABLED_ON_NAVY,
  "inverse-ghost": `${DISABLED_ON_NAVY} disabled:border-white/10`,
  amber: DISABLED,
};

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-brand hover:bg-brand-hover",
  secondary: SECONDARY,
  ghost: "border border-line-strong bg-card text-ink hover:border-navy/40 hover:bg-well",
  danger: "border border-danger/45 bg-card text-danger hover:border-danger hover:bg-danger-soft",
  soft: "bg-well text-ink hover:bg-info-soft",
  inverse: "bg-paper text-paper-ink hover:bg-paper-well",
  "inverse-ghost": "border border-white/20 bg-white/8 text-white hover:bg-white/16",
  amber: SECONDARY,
};

type Size = "xs" | "sm" | "md" | "lg";

type StyleProps = {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  /** Fully rounded (marketing). */
  pill?: boolean;
  /** Trailing arrow in a circle, for the lead marketing action. */
  arrow?: boolean;
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> &
  StyleProps & {
    /** Shows a spinner, locks the button, and sets aria-busy. */
    loading?: boolean;
  };

type LinkButtonProps = LinkProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> &
  StyleProps;

function buttonClassName({
  className,
  variant,
  size,
  fullWidth,
  pill,
  arrow,
  loading,
}: StyleProps & { className?: string; variant: Variant; size: Size; loading?: boolean }) {
  return cn(
    "pressable inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold",
    loading ? "pointer-events-none cursor-wait" : ["disabled:cursor-not-allowed", disabledVariants[variant]],
    pill ? "rounded-full" : "rounded-control",
    size === "xs" && "h-8 px-2.5 text-xs",
    size === "sm" && "h-9 px-3.5 text-[13px]",
    size === "md" && "h-11 px-4 text-sm",
    size === "lg" && "h-12 px-5 text-[15px]",
    arrow && (size === "lg" ? "pr-2" : "pr-1.5"),
    fullWidth && "w-full",
    variants[variant],
    className
  );
}

function withArrow(children: ReactNode, size: Size, variant: Variant) {
  return (
    <>
      {children}
      <span
        aria-hidden
        className={cn(
          "ml-1 grid shrink-0 place-items-center rounded-full",
          size === "lg" ? "h-8 w-8" : "h-6 w-6",
          variant === "primary" || variant === "secondary" || variant === "amber"
            ? "bg-white/18"
            : "bg-ink/8"
        )}
      >
        <Icon name="arrow-right" size={size === "lg" ? 16 : 14} />
      </span>
    </>
  );
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
  pill,
  arrow,
  type = "button",
  loading = false,
  disabled,
  children,
  ...props
}: Props) {
  return (
    <button
      type={type}
      className={buttonClassName({ className, variant, size, fullWidth, pill, arrow, loading })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <Spinner
          className={size === "xs" || size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"}
        />
      )}
      {arrow ? withArrow(children, size, variant) : children}
    </button>
  );
}

export function ButtonLink({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
  pill,
  arrow,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      className={buttonClassName({ className, variant, size, fullWidth, pill, arrow })}
      {...props}
    >
      {arrow ? withArrow(children, size, variant) : children}
    </Link>
  );
}
