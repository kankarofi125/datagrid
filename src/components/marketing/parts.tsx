import type { ReactNode } from "react";
import type { NetworkCode } from "@/lib/phone";
import { cn } from "@/lib/cn";

/** Page column shared by every public page: tiles edge to edge, with the one gutter around them. */
export const WRAP = "mx-auto w-full max-w-[1640px] px-2 lg:px-gutter";

export const H1 = "display text-[clamp(2.75rem,7.4vw,6.25rem)] text-ink";
export const H2 = "display text-[clamp(2.125rem,4.8vw,4rem)] text-ink";
export const LEAD = "text-[17px] leading-relaxed text-ink/72 lg:text-lg";

/** Carrier presentation. `code` matches the catalogue, `slug` the rates route. */
export const CARRIERS: { code: NetworkCode; name: string; slug: string; dot: string }[] = [
  { code: "MTN", name: "MTN", slug: "mtn", dot: "bg-mtn" },
  { code: "AIRTEL", name: "Airtel", slug: "airtel", dot: "bg-airtel" },
  { code: "GLO", name: "Glo", slug: "glo", dot: "bg-glo" },
  { code: "NINEMOBILE", name: "9mobile", slug: "9mobile", dot: "bg-ninemobile" },
];

export function carrierOf(code: string) {
  return CARRIERS.find((c) => c.code === code);
}

export function formatSize(sizeMb: number) {
  if (sizeMb < 1000) return `${sizeMb} MB`;
  return `${Number((sizeMb / 1024).toFixed(1))} GB`;
}

export function formatDays(days: number) {
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** A section's title on the canvas, between two groups of tiles. */
export function SectionHead({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-reveal="up"
      className={cn(
        "flex flex-col gap-4 px-3 pb-7 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:px-5 lg:pb-10",
        className
      )}
    >
      <h2 className={cn(H2, "max-w-[14em]")}>{title}</h2>
      {children && <p className="max-w-sm text-base leading-relaxed text-ink/72 lg:pb-1.5">{children}</p>}
    </div>
  );
}
