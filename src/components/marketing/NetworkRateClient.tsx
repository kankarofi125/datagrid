import type { CSSProperties } from "react";
import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import { RateBoard } from "@/components/landing/RateBoard";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { CARRIERS, H1, LEAD, WRAP } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

const CODE_ALIASES: Record<string, string> = {
  "9MOBILE": "NINEMOBILE",
  ETISALAT: "NINEMOBILE",
};

export function NetworkRateClient({ network }: { network: string }) {
  const code =
    CODE_ALIASES[network.toUpperCase()] || network.toUpperCase();
  const current = CARRIERS.find((c) => c.code === code);
  const name = current?.name ?? network;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <MarketingHeader />

      <main id="main" className="flex-1">
        <div className={cn(WRAP, "py-8 lg:py-14")}>
          {/* Installed app only: browsers have their own back button. */}
          <div className="mb-6 hidden [@media(display-mode:standalone)]:block">
            <BackButton
              variant="inline"
              fallbackHref="/rates"
              label="Back to all network rates"
            />
          </div>

          <div className="motion-lg flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="rise-group">
              <p className="eyebrow-pill">{name} data</p>
              <h1 className={cn(H1, "mt-5")}>
                {name} data plans <span className="block text-brand">and prices.</span>
              </h1>
              <p className={cn(LEAD, "mt-5 max-w-lg")}>
                Current {name} bundles by plan type. Choose one to check out from your wallet.
              </p>
            </div>

            <nav aria-label="Other networks" className="rise" style={{ "--i": 3 } as CSSProperties}>
              <ul className="grid grid-cols-2 gap-2 sm:flex">
                {CARRIERS.map((carrier) => (
                  <li key={carrier.slug}>
                    <Link
                      href={`/rates/${carrier.slug}`}
                      aria-current={carrier.code === code ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
                        carrier.code === code
                          ? "border-forest bg-forest text-white"
                          : "border-line bg-card text-forest hover:border-line-strong hover:bg-well"
                      )}
                    >
                      <span aria-hidden className={cn("h-2 w-2 rounded-full", carrier.dot)} />
                      {carrier.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="mt-10">
            {/* Keyed: moving between networks must reset the board's initial network. */}
            <RateBoard key={code} lockedNetwork={code} />
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
