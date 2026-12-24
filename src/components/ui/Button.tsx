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
  /** White button for use on forest tiles. */
  | "inverse"
  /** Quiet button for use on forest tiles. */
  | "inverse-ghost";

/** Disabled looks, per surface. Not applied while loading, which stays solid. */
const DISABLED = "disabled:bg-well-2 disabled:text-ink/45";
const DISABLED_ON_FOREST = "disabled:bg-white/12 disabled:text-white/45";

const disabledVariants: Record<Variant, string> = {
  primary: DISABLED,
  secondary: DISABLED,
  ghost: DISABLED,
  danger: DISABLED,
  soft: DISABLED,
  inverse: DISABLED_ON_FOREST,
  "inverse-ghost": DISABLED_ON_FOREST,
};

const variants: Record<Variant, string> = {
  /** The one next step on the screen. */
  primary: "bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "bg-forest text-white hover:bg-forest-3",
  ghost: "bg-card text-ink ring-1 ring-inset ring-line-strong hover:bg-well",
  danger: "bg-danger-soft text-danger hover:bg-danger hover:text-card",
  soft: "bg-well text-ink hover:bg-well-2",
  inverse: "bg-paper text-paper-ink hover:bg-paper-well",
  "inverse-ghost": "bg-white/12 text-white hover:bg-white/20",
};

type Size = "xs" | "sm" | "md" | "lg";

type StyleProps = {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  /** Trailing arrow in a square of its own, for the lead action on a public page. */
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
  arrow,
  loading,
}: StyleProps & { className?: string; variant: Variant; size: Size; loading?: boolean }) {
  return cn(
    "pressable group/btn inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold",
    loading ? "pointer-events-none cursor-wait" : ["disabled:cursor-not-allowed", disabledVariants[variant]],
    size === "xs" || size === "sm" ? "rounded-[11px]" : "rounded-control",
    size === "xs" && "h-8 px-2.5 text-xs",
    size === "sm" && "h-9 px-3.5 text-[13px]",
    size === "md" && "h-11 px-4 text-sm",
    size === "lg" && "h-13 px-6 text-[15px]",
    arrow && (size === "lg" ? "pr-1.5" : "pr-1"),
    fullWidth && "w-full",
    variants[variant],
    className
  );
}

function withArrow(children: ReactNode, size: Size) {
  return (
    <>
      {children}
      <span
        aria-hidden
        className={cn(
          "ml-1.5 grid shrink-0 place-items-center transition-transform duration-200 group-hover/btn:translate-x-0.5",
          size === "lg" ? "h-10 w-10 rounded-[10px]" : "h-8 w-8 rounded-[9px]",
          "bg-current/12"
        )}
      >
        <Icon name="arrow-right" size={size === "lg" ? 18 : 16} strokeWidth={2.2} />
      </span>
    </>
  );
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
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
      className={buttonClassName({ className, variant, size, fullWidth, arrow, loading })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <Spinner
          className={size === "xs" || size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"}
        />
      )}
      {arrow ? withArrow(children, size) : children}
    </button>
  );
}

export function ButtonLink({
  className,
  variant = "primary",
  size = "md",
  fullWidth,
  arrow,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link
      className={buttonClassName({ className, variant, size, fullWidth, arrow })}
      {...props}
    >
      {arrow ? withArrow(children, size) : children}
    </Link>
  );
}
