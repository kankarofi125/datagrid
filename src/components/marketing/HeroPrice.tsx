"use client";

import Link from "next/link";
import { useState } from "react";
import { carrierOf, formatDays, formatSize } from "@/components/marketing/parts";
import { ButtonLink } from "@/components/ui/Button";
import { NetworkSquares } from "@/components/ui/NetworkSquares";
import { siteHref } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import type { NetworkCode } from "@/lib/phone";

export type HeroPlan = {
  id: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  networkCode: NetworkCode;
};

/** One real plan per network, from the catalogue: pick a network and see its price. */
export function HeroPrice({ plans }: { plans: HeroPlan[] }) {
  const [network, setNetwork] = useState<NetworkCode>(plans[0]?.networkCode ?? "MTN");
  const plan = plans.find((p) => p.networkCode === network);

  if (!plan) {
    return (
      <div className="flex flex-1 flex-col justify-between gap-6">
        <p className="display text-3xl lg:text-4xl">MTN, Airtel, Glo and 9mobile</p>
        <ButtonLink href="/rates" variant="inverse" size="lg" fullWidth>
          See data prices
        </ButtonLink>
      </div>
    );
  }

  return (
    <>
      <NetworkSquares
        value={network}
        onChange={setNetwork}
        disabled={(code) => !plans.some((p) => p.networkCode === code)}
      />
      <div aria-live="polite" className="my-auto py-6 lg:py-4">
        <p className="text-base font-semibold text-ink/72">
          {carrierOf(network)?.name} {formatSize(plan.sizeMb)}, {formatDays(plan.validityDays)}
        </p>
        <p key={plan.id} className="display num pop mt-1 text-[clamp(3.5rem,17vw,5.5rem)] lg:text-[clamp(3.75rem,6vw,6.5rem)]">
          {formatNaira(plan.retailPrice, { compact: true })}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <ButtonLink
          href={siteHref(`/services?service=data&planId=${plan.id}`)}
          variant="inverse"
          size="lg"
          className="flex-1"
        >
          Buy {formatSize(plan.sizeMb)}
        </ButtonLink>
        <Link
          href="/rates"
          className="inline-flex min-h-13 items-center rounded-control px-4 text-[15px] font-semibold hover:bg-white/10"
        >
          All prices
        </Link>
      </div>
    </>
  );
}
