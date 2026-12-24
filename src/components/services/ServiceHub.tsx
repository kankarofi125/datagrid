import Link from "next/link";
import { SERVICES } from "@/components/layout/places";
import { step } from "@/components/layout/motion";
import { Glyph } from "@/components/ui/Glyph";
import type { ServiceKey } from "@/components/services/service-options";
import { cn } from "@/lib/cn";

/** Where each tile sits. Data is what people come for, so it is the big one. */
export const HUB_SPANS = [
  "col-span-2 row-span-2",
  "",
  "",
  "",
  "",
  "col-span-2 lg:col-span-4",
];

/** /services with nothing chosen: the six things to buy. */
export function ServiceHub({ off }: { off: readonly ServiceKey[] }) {
  return (
    <div className="px-3 pb-3 pt-1 lg:px-gutter lg:pb-gutter lg:pt-0">
      <h1 className="sr-only">Buy</h1>
      <nav aria-label="Services" className="bento auto-rows-[8rem] grid-cols-2 lg:auto-rows-[13rem] lg:grid-cols-4">
        {SERVICES.map((place, i) => {
          const isOff = off.some((key) => place.href === `/services?service=${key}`);
          const big = i === 0;
          return (
            <Link
              key={place.href}
              href={place.href}
              data-haptic="navigation"
              style={step(i)}
              className={cn(
                "rise pressable group flex min-w-0 flex-col justify-between p-4 lg:p-6",
                big ? "forest-card grid-mark" : "surface surface-interactive text-ink",
                HUB_SPANS[i]
              )}
            >
              <Glyph
                name={place.glyph}
                size={big ? 72 : 36}
                cut={big ? "var(--forest)" : "var(--card)"}
                className={cn(
                  "transition-transform duration-300 ease-(--ease-land) group-hover:-translate-y-0.5",
                  isOff && "opacity-45"
                )}
              />
              <span className="min-w-0">
                <span className={cn("block truncate", big ? "display text-[44px] lg:text-[64px]" : "text-[15px] font-bold lg:text-xl")}>
                  {place.label}
                </span>
                <span className={cn("block truncate text-xs lg:text-[13px]", "text-ink/65")}>
                  {isOff ? "Unavailable" : place.note}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
