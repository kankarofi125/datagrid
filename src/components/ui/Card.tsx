import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CardTag = "div" | "section" | "article" | "aside" | "ul" | "li";

export function Card({
  as: Tag = "div",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: CardTag;
}) {
  return (
    <Tag className={cn("surface", className)} {...props}>
      {children}
    </Tag>
  );
}

export function CardHeading({
  kicker,
  title,
  description,
  action,
  className,
}: {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-2.5 sm:gap-3", className)}>
      <div className="min-w-0">
        {kicker && (
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-green lg:text-[11px]">
            {kicker}
          </p>
        )}
        <h2 className={cn("font-semibold tracking-[-0.015em] text-ink", kicker ? "mt-1 text-[15px] lg:text-base" : "text-[15px] lg:text-base")}>
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-ink/58 lg:text-[13px]">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
