import Link from "next/link";
import type { ReactNode } from "react";
import { MarketingPage } from "@/components/marketing/MarketingChrome";
import { CARRIERS, H1 } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

const NOTES = [
  {
    title: "Check the plan type",
    body: "SME, corporate gifting and gifting plans can differ in price and validity on the same network.",
  },
  {
    title: "Check the number",
    body: "A delivered bundle cannot be called back, so confirm the number and network before you pay.",
  },
  {
    title: "Prices can change",
    body: "The amount shown when you confirm with your PIN is the amount that leaves your wallet.",
  },
];

/** Title and network links of the price pages. */
export function PricesHead({ title, current }: { title: string; current?: string }) {
  return (
    <div className="flex flex-col gap-7 px-3 pb-8 pt-10 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:px-5 lg:pb-10 lg:pt-20">
      <h1 className={cn(H1, "rise min-w-0 max-w-[9em]")}>{title}</h1>
      <nav aria-label="Prices by network" className="rise shrink-0">
        <ul className="grid grid-cols-4 gap-1.5 lg:grid-cols-2 lg:gap-2">
          {CARRIERS.map((carrier) => (
            <li key={carrier.slug}>
              <Link
                href={`/rates/${carrier.slug}`}
                aria-current={carrier.slug === current ? "page" : undefined}
                className={cn(
                  "flex h-20 flex-col justify-between rounded-[20px] p-3 text-[13px] font-bold transition-colors lg:h-24 lg:w-32 xl:w-40 lg:p-4 lg:text-lg",
                  carrier.slug === current ? "bg-forest text-white" : "bg-card hover:bg-well-2"
                )}
              >
                <span aria-hidden className={cn("h-3.5 w-3.5 rounded-[5px] lg:h-5 lg:w-5 lg:rounded-[7px]", carrier.dot)} />
                {carrier.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function RatesClient({ children }: { children: ReactNode }) {
  return (
    <MarketingPage>
      <PricesHead title="Every plan, one clear price" />
      {children}
      <ul className="bento pt-gutter md:grid-cols-3">
        {NOTES.map((note) => (
          <li key={note.title} data-reveal="up" className="moss-panel p-5 lg:p-7">
            <h2 className="text-lg font-bold tracking-[-0.02em]">{note.title}</h2>
            <p className="mt-2 text-[15px] leading-normal text-ink/80">{note.body}</p>
          </li>
        ))}
      </ul>
    </MarketingPage>
  );
}
