"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { carrierOf, formatDays, formatSize } from "@/components/marketing/parts";
import { ButtonLink } from "@/components/ui/Button";
import { NETWORK_LOOK } from "@/components/ui/NetworkSquares";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { siteHref } from "@/lib/domains";

type PlanRow = {
  id: string;
  name: string;
  type: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  networkCode: string;
  networkName: string;
};

const CATEGORIES = [
  { value: "ALL", label: "All types" },
  { value: "SME", label: "SME" },
  { value: "CG", label: "Corporate gifting" },
  { value: "SME2", label: "SME2" },
  { value: "GIFTING", label: "Gifting" },
] as const;

const PREVIEW = 6;

function buyHref(plan: PlanRow) {
  return siteHref(`/services?service=data&planId=${plan.id}`);
}

function typeLabel(type: string) {
  return CATEGORIES.find((c) => c.value === type)?.label ?? type;
}

/**
 * Data price list from the public catalogue. `compact` is the landing preview:
 * the four networks as squares and the first six plans, with a link to the rest.
 */
export function RateBoard({
  lockedNetwork,
  compact = false,
}: {
  lockedNetwork?: string;
  compact?: boolean;
}) {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  // lockedNetwork is static per page — initial state only, no sync effect.
  const [network, setNetwork] = useState<string>(
    lockedNetwork || (compact ? "MTN" : "ALL")
  );
  const [category, setCategory] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/catalog/plans")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!cancelled) setPlans((d.plans || []) as PlanRow[]);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    let list = plans;
    if (network !== "ALL") list = list.filter((p) => p.networkCode === network);
    if (category !== "ALL") list = list.filter((p) => p.type === category);
    // The preview leads with month-long plans, the ones people compare.
    if (compact) {
      list = [...list].sort(
        (a, b) => Number(b.validityDays >= 30) - Number(a.validityDays >= 30)
      );
    }
    return list;
  }, [plans, network, category, compact]);

  const slug = carrierOf(network)?.slug;
  // New key on a network or filter change, so the new plans land.
  const view = `${network}-${category}`;
  const status = (
    <p className="sr-only" role="status">
      {loading ? "Loading prices" : `${filtered.length} plans shown`}
    </p>
  );
  const empty = (
    <div key={view} className="rise surface flex flex-col items-start px-6 py-12">
      <p className="display text-2xl">No plans to show</p>
      <p className="mt-2 max-w-xs text-[15px] text-ink/72">
        {failed
          ? "Prices could not be loaded. Refresh the page to try again."
          : plans.length
            ? "Try another network or plan type."
            : "Data is not on sale right now. Please check back soon."}
      </p>
    </div>
  );

  if (compact) {
    return (
      <div className="bento lg:grid-cols-12">
        <div
          data-reveal="up"
          className="forest-card flex flex-col justify-between gap-6 rounded-[26px] p-4 lg:col-span-4 lg:rounded-[34px] lg:p-7"
        >
          <NetworkTiles value={network} onChange={setNetwork} />
          <ButtonLink href={slug ? `/rates/${slug}` : "/rates"} variant="inverse" size="lg" fullWidth>
            All {carrierOf(network)?.name} plans
          </ButtonLink>
        </div>
        {status}
        {/* Keeps room for six plans, so changing network does not move the page. */}
        <div data-reveal="up" className="min-h-[25.5rem] sm:min-h-[17rem] lg:col-span-8 lg:min-h-[27rem]">
          {!loading && filtered.length === 0 ? (
            empty
          ) : (
            <ul
              key={loading ? "loading" : view}
              className="bento rise-group h-full grid-cols-2 sm:grid-cols-3 lg:grid-rows-2"
            >
              {loading
                ? Array.from({ length: PREVIEW }, (_, i) => <li key={i} className="surface h-32 lg:h-full" />)
                : filtered.slice(0, PREVIEW).map((plan) => (
                    <li key={plan.id}>
                      <Link
                        href={buyHref(plan)}
                        aria-label={`Buy ${plan.name} for ${formatNaira(plan.retailPrice)}`}
                        className="surface group flex h-full min-h-32 flex-col justify-between p-4 lg:p-6"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="display num text-[1.75rem] lg:text-[2.75rem]">{formatSize(plan.sizeMb)}</span>
                          <Icon
                            name="arrow-up-right"
                            size={20}
                            className="mt-1 text-ink/50 transition-colors group-hover:text-ink"
                          />
                        </span>
                        <span>
                          <span className="num block text-lg font-bold lg:text-2xl">
                            {formatNaira(plan.retailPrice, { compact: true })}
                          </span>
                          <span className="mt-0.5 block text-[13px] text-ink/72">
                            {typeLabel(plan.type)}, {formatDays(plan.validityDays)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-gutter">
        <div
          role="group"
          aria-label="Plan type"
          className="no-scrollbar -mx-2 flex gap-1.5 overflow-x-auto px-2 lg:mx-0 lg:px-0"
        >
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={category === c.value}
              onClick={() => setCategory(c.value)}
              className="chip bg-card whitespace-nowrap aria-pressed:bg-forest"
            >
              {c.label}
            </button>
          ))}
        </div>
      {status}

      {loading ? (
        <div aria-hidden className="surface space-y-2 p-4 lg:p-6">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-14 rounded-[14px]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        empty
      ) : (
        <div className="surface p-2 lg:p-4">
          <table className="hidden w-full text-left md:table">
            <caption className="sr-only">Data plans and prices</caption>
            <thead className="text-[13px] text-ink/72">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Size</th>
                {network === "ALL" && <th scope="col" className="px-4 py-3 font-semibold">Network</th>}
                <th scope="col" className="px-4 py-3 font-semibold">Type</th>
                <th scope="col" className="px-4 py-3 font-semibold">Lasts</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Price</th>
                <th scope="col" className="w-28 px-4 py-3">
                  <span className="sr-only">Buy</span>
                </th>
              </tr>
            </thead>
            <tbody key={view} className="rise-group">
              {filtered.map((plan) => (
                <tr key={plan.id} className="group border-t border-line">
                  <th scope="row" className="display num px-4 py-4 text-2xl">
                    {formatSize(plan.sizeMb)}
                  </th>
                  {network === "ALL" && (
                    <td className="px-4 py-4 text-[15px] font-semibold">
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden
                          className={cn("h-3 w-3 rounded-[4px]", carrierOf(plan.networkCode)?.dot)}
                        />
                        {carrierOf(plan.networkCode)?.name ?? plan.networkName}
                      </span>
                    </td>
                  )}
                  <td className="px-4 py-4 text-[15px] text-ink/72">{typeLabel(plan.type)}</td>
                  <td className="num px-4 py-4 text-[15px] text-ink/72">{formatDays(plan.validityDays)}</td>
                  <td className="num px-4 py-4 text-right text-xl font-bold">{formatNaira(plan.retailPrice)}</td>
                  <td className="py-3 pl-4 pr-2 text-right">
                    <Link
                      href={buyHref(plan)}
                      aria-label={`Buy ${plan.name}`}
                      className="inline-flex h-11 items-center rounded-control bg-well px-5 text-[15px] font-semibold transition-colors hover:bg-forest hover:text-white group-hover:bg-well-2 group-hover:hover:bg-forest"
                    >
                      Buy
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul key={view} className="rise-group md:hidden">
            {filtered.map((plan) => (
              <li key={plan.id} className="border-t border-line first:border-t-0">
                <Link
                  href={buyHref(plan)}
                  aria-label={`Buy ${plan.name} for ${formatNaira(plan.retailPrice)}`}
                  className="flex min-h-18 items-center gap-3 rounded-[16px] px-3 py-3 active:bg-well"
                >
                  <span className="min-w-0 flex-1">
                    <span className="display num block text-[1.375rem]">{formatSize(plan.sizeMb)}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-[13px] text-ink/72">
                      {network === "ALL" && (
                        <>
                          <span
                            aria-hidden
                            className={cn("h-2.5 w-2.5 rounded-[3px]", carrierOf(plan.networkCode)?.dot)}
                          />
                          {carrierOf(plan.networkCode)?.name ?? plan.networkName},{" "}
                        </>
                      )}
                      {typeLabel(plan.type)}, {formatDays(plan.validityDays)}
                    </span>
                  </span>
                  <span className="num text-lg font-bold">{formatNaira(plan.retailPrice)}</span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-ink/50" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The four networks as the mark. */
function NetworkTiles({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <div role="group" aria-label="Network" className="grid grid-cols-4 gap-1.5 lg:grid-cols-2 lg:gap-gutter">
      {NETWORK_LOOK.map(({ code, square, chosen }) => (
        <button
          key={code}
          type="button"
          aria-pressed={value === code}
          onClick={() => onChange(code)}
          className={cn(
            "pressable flex min-h-18 min-w-0 flex-col justify-between rounded-[18px] p-3 text-left text-[13px] font-bold lg:min-h-32 lg:rounded-[24px] lg:p-5 lg:text-xl",
            value === code ? chosen : "bg-well hover:bg-well-2"
          )}
        >
          <span
            aria-hidden
            className={cn("h-3 w-3 rounded-[4px] lg:h-6 lg:w-6 lg:rounded-[8px]", value === code ? "bg-current" : square)}
          />
          <span className="truncate">{carrierOf(code)?.name}</span>
        </button>
      ))}
    </div>
  );
}
