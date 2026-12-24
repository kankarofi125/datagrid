import Link from "next/link";
import type { ReactNode } from "react";
import { carrierOf, formatSize } from "@/components/marketing/parts";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";
import { formatNaira } from "@/lib/money";

export type BentoPlan = {
  id: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  type: string;
  networkCode: string;
};

function Tile({
  glyph,
  title,
  line,
  look = "surface",
  className,
  children,
}: {
  glyph: GlyphName;
  title: string;
  line: string;
  look?: "surface" | "forest-card" | "moss-panel";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <li data-reveal="up" className={cn("min-w-0", className)}>
      <Link
        href={siteHref("/signup")}
        className={cn(look, "group flex h-full min-h-56 flex-col rounded-[26px] p-5 lg:min-h-80 lg:rounded-[34px] lg:p-8")}
      >
        <div className="flex items-start justify-between gap-4">
          <Glyph
            name={glyph}
            size={44}
            lit
            cut={look === "forest-card" ? "var(--forest)" : look === "moss-panel" ? "var(--sage)" : "var(--card)"}
          />
          <Icon
            name="arrow-up-right"
            size={24}
            strokeWidth={2}
            className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1"
          />
        </div>
        <h3 className="display mt-5 text-[2rem] lg:text-[2.75rem]">{title}</h3>
        <p className="mt-2 max-w-md text-[15px] leading-normal text-ink/72">{line}</p>
        {children && (
          <div aria-hidden className="mt-auto pt-7">
            {children}
          </div>
        )}
      </Link>
    </li>
  );
}

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

/** Every service, each with a piece of its own screen. The plan prices are real; the rest are examples. */
export function ServicesBento({ plans }: { plans: BentoPlan[] }) {
  return (
    <ul className="bento lg:grid-cols-12">
      <Tile
        glyph="data"
        title="Data"
        line="SME, corporate and gifting plans on all four networks."
        className="lg:col-span-7"
      >
        {plans.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5 lg:gap-2">
            {plans.map((plan, i) => (
              <div key={plan.id} data-selected={i === 0 || undefined} className="option-card min-w-0 p-3 lg:p-4.5">
                <p className="display num whitespace-nowrap text-[clamp(1.25rem,5.4vw,2rem)]">{formatSize(plan.sizeMb)}</p>
                <p className="mt-1 truncate text-xs text-ink/72">{carrierOf(plan.networkCode)?.name}</p>
                <p className="num mt-4 text-[15px] font-bold lg:mt-8 lg:text-lg">
                  {formatNaira(plan.retailPrice, { compact: true })}
                </p>
              </div>
            ))}
          </div>
        )}
      </Tile>

      <Tile
        glyph="airtime"
        title="Airtime"
        line="Type the number. We find the network."
        look="moss-panel"
        className="lg:col-span-5"
      >
        <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-2 lg:gap-2">
          {["₦100", "₦200", "₦500", "₦1,000"].map((amount, i) => (
            <span
              key={amount}
              className={cn(
                "num grid h-16 place-items-center rounded-[18px] text-[15px] font-bold lg:h-20 lg:text-2xl",
                i === 2 ? "bg-forest text-white" : "bg-card"
              )}
            >
              {amount}
            </span>
          ))}
        </div>
      </Tile>

      <Tile
        glyph="electricity"
        title="Electricity"
        line="We check the name on the meter first. The token stays on your receipt."
        look="forest-card"
        className="lg:col-span-5"
      >
        <p className="font-code text-[clamp(1.375rem,6.4vw,2.25rem)] font-semibold leading-tight tracking-tight">
          4821 0937
          <br />
          5512 6604
          <br />
          <span className="text-brand">3178</span>
        </p>
      </Tile>

      <Tile glyph="cable" title="Cable TV" line="Check the smartcard, pick a bouquet, pay." className="lg:col-span-4">
        <p className="display text-[clamp(1.75rem,8vw,2.5rem)] leading-[1.12]">
          DStv
          <br />
          <span className="text-ink/65">GOtv</span>
          <br />
          <span className="text-ink/65">StarTimes</span>
        </p>
      </Tile>

      <Tile
        glyph="pins"
        title="Exam pins"
        line="WAEC, NECO and NABTEB result checkers, saved on the receipt."
        className="lg:col-span-3"
      >
        <p className="font-code text-[clamp(1.375rem,6.4vw,2.25rem)] font-semibold leading-tight tracking-tight">
          •••• ••••
          <br />
          7392
        </p>
      </Tile>

      <Tile
        glyph="identity"
        title="NIN and BVN"
        line="Slips, TIN lookups and CAC checks, for records you are allowed to see."
        className="lg:col-span-5"
      />

      <Tile
        glyph="autopay"
        title="Auto-pay"
        line="A data bundle every Friday, without thinking about it."
        look="moss-panel"
        className="lg:col-span-7"
      >
        <div className="grid grid-cols-7 gap-1.5 lg:gap-2">
          {WEEK.map((day, i) => (
            <span
              key={i}
              className={cn(
                "grid aspect-square max-h-24 w-full place-items-center rounded-[22%] text-base font-bold lg:text-2xl",
                i === 4 ? "bg-forest text-white" : "bg-card"
              )}
            >
              {day}
            </span>
          ))}
        </div>
      </Tile>
    </ul>
  );
}
