import Link from "next/link";
import { SERVICES } from "@/components/layout/places";
import { HeroPrice, type HeroPlan } from "@/components/marketing/HeroPrice";
import { OrderDemo } from "@/components/marketing/OrderDemo";
import { Glyph } from "@/components/ui/Glyph";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";
import look from "./HeroScene.module.css";

const TILE = "min-w-0 rounded-[26px] lg:rounded-[34px]";

/** The mark, as big as the screen: three forest tiles and the lit one, which opens an account. */
export function HeroScene({ plans }: { plans: HeroPlan[] }) {
  return (
    <section
      className={cn(
        "bento grid-cols-2 pt-2 lg:pt-gutter",
        "lg:h-[calc(100dvh-4rem-3*var(--gutter))] lg:max-h-[960px] lg:min-h-[690px] lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1.6fr)_minmax(0,1fr)]"
      )}
    >
      <div
        className={cn(
          "forest-card col-span-2 flex min-h-[min(27rem,58dvh)] flex-col justify-between gap-6 p-5 sm:p-8 lg:col-span-1 lg:min-h-0",
          TILE,
          look.tile,
          look.topLeft
        )}
      >
        <ul className="grid max-w-sm grid-cols-6 gap-1.5 lg:flex lg:max-w-none lg:gap-2">
          {SERVICES.map((service) => (
            <li key={service.href}>
              <Link
                href={siteHref(service.href)}
                aria-label={service.label}
                title={service.label}
                className="grid aspect-square w-full place-items-center rounded-[14px] bg-white/10 text-white transition-colors [--glyph-cut:var(--forest)] hover:bg-brand hover:text-on-brand hover:[--glyph-cut:var(--brand)] hover:[--lit:#fff] lg:w-15 lg:rounded-[17px]"
              >
                <Glyph name={service.glyph} size={26} cut="var(--glyph-cut)" />
              </Link>
            </li>
          ))}
        </ul>
        <div>
          <h1 className="display text-[clamp(2.875rem,12.6vw,5rem)] leading-[0.96] lg:text-[min(6.1vw,9.4dvh,7rem)]">
            Data, airtime, light and TV. One wallet.
          </h1>
          <p className="mt-4 max-w-[34em] text-[17px] leading-normal text-ink/72 lg:mt-5 lg:text-lg">
            Add money once, pay for everything, and keep the receipt for every order.
          </p>
        </div>
      </div>

      <div className={cn("forest-card flex flex-col p-4 lg:p-8", TILE, look.tile, look.bottomLeft)}>
        <OrderDemo />
      </div>

      <Link
        href={siteHref("/signup")}
        className={cn(
          "amber-card group flex flex-col justify-between p-4 transition-colors hover:bg-brand-hover lg:p-8",
          TILE,
          look.tile,
          look.bottomRight
        )}
      >
        <span className="flex justify-end">
          <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-ink [color:var(--brand)] transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 lg:h-14 lg:w-14 lg:rounded-[18px]">
            <Icon name="arrow-up-right" size={24} strokeWidth={2.2} />
          </span>
        </span>
        <span className="display text-[clamp(1.75rem,7.4vw,2.75rem)] lg:text-[clamp(2.5rem,3.7vw,4rem)]">
          Create free account
        </span>
      </Link>

      <div
        id="buy"
        className={cn(
          "forest-card col-span-2 flex scroll-mt-24 flex-col p-4 sm:p-6 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:p-7",
          TILE,
          look.tile,
          look.topRight
        )}
      >
        <HeroPrice plans={plans} />
      </div>
    </section>
  );
}
