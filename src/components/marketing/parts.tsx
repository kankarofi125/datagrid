import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Page column shared by every public page. */
export const WRAP = "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8";

export const H1 =
  "text-[clamp(2.5rem,5.6vw,4.25rem)] font-bold leading-[1.06] tracking-[-0.03em] text-forest";
export const H2 =
  "text-[clamp(1.875rem,3.6vw,2.75rem)] font-bold leading-[1.12] tracking-[-0.03em] text-forest";
export const LEAD = "text-base leading-relaxed text-ink/72 sm:text-lg";

/** Carrier presentation. `code` matches the catalogue, `slug` the rates route. */
export const CARRIERS = [
  { code: "MTN", name: "MTN", slug: "mtn", dot: "bg-mtn" },
  { code: "AIRTEL", name: "Airtel", slug: "airtel", dot: "bg-airtel" },
  { code: "GLO", name: "Glo", slug: "glo", dot: "bg-glo" },
  { code: "NINEMOBILE", name: "9mobile", slug: "9mobile", dot: "bg-ninemobile" },
] as const;

export function carrierOf(code: string) {
  return CARRIERS.find((c) => c.code === code);
}

export function formatSize(sizeMb: number) {
  if (sizeMb < 1000) return `${sizeMb} MB`;
  return `${Number((sizeMb / 1024).toFixed(1))} GB`;
}

export function SectionHead({
  eyebrow,
  title,
  children,
  action,
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-12",
        className
      )}
    >
      <div data-reveal="up" className="max-w-2xl">
        <p className="eyebrow-pill">{eyebrow}</p>
        <h2 className={cn(H2, "mt-4 text-balance")}>{title}</h2>
      </div>
      {(children || action) && (
        <div data-reveal="up" className="max-w-md lg:pb-1">
          {children && <p className="text-base leading-relaxed text-ink/72">{children}</p>}
          {action && <div className="mt-4">{action}</div>}
        </div>
      )}
    </div>
  );
}
