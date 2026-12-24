"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { CARRIERS, carrierOf, formatSize } from "@/components/marketing/parts";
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

const PREVIEW_ROWS = 6;

function buyHref(plan: PlanRow) {
  return siteHref(`/services?service=data&planId=${plan.id}`);
}

function typeLabel(type: string) {
  return CATEGORIES.find((c) => c.value === type)?.label ?? type;
}

function validity(days: number) {
  return `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * Data price list from the public catalogue. `compact` is the landing preview:
 * network tabs and the first few plans, with a link to the rest.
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

  const visible = compact ? filtered.slice(0, PREVIEW_ROWS) : filtered;
  const tabs = [
    ...(compact ? [] : [{ code: "ALL", name: "All networks", dot: "" }]),
    ...CARRIERS,
  ];
  const slug = carrierOf(network)?.slug;
  // New key on a tab or filter change, so the new rows rise in.
  const view = `${network}-${category}`;

  return (
    <div className="surface overflow-hidden">
      {(!lockedNetwork || !compact) && (
        <div className="space-y-3 border-b border-line p-4 sm:p-5">
          {!lockedNetwork && (
            <div role="group" aria-label="Network" className="segmented flex w-full max-w-xl">
              {tabs.map((tab) => (
                <button
                  key={tab.code}
                  type="button"
                  aria-pressed={network === tab.code}
                  onClick={() => setNetwork(tab.code)}
                  className={cn(
                    "flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-2 text-[13px] font-semibold transition",
                    network === tab.code
                      ? "bg-card text-forest shadow-soft"
                      : "text-ink/60 hover:text-forest"
                  )}
                >
                  {tab.dot && (
                    <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full max-sm:hidden", tab.dot)} />
                  )}
                  {tab.code === "ALL" ? "All" : tab.name}
                </button>
              ))}
            </div>
          )}
          {!compact && (
            <div
              role="group"
              aria-label="Plan type"
              className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5"
            >
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={category === c.value}
                  onClick={() => setCategory(c.value)}
                  className="chip min-h-11 shrink-0 whitespace-nowrap"
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="sr-only" role="status">
        {loading ? "Loading prices" : `${filtered.length} plans shown`}
      </p>

      {/* The preview keeps room for six rows, so changing network does not move the page. */}
      <div className={cn(compact && "min-h-[389px] md:min-h-[358px]")}>
        {loading ? (
          <div aria-hidden className="space-y-3 p-4 sm:p-5">
            {Array.from({ length: compact ? PREVIEW_ROWS : 8 }, (_, i) => (
              <div key={i} className="skeleton h-10" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div key={view} className="rise flex flex-col items-center px-5 py-12 text-center">
            <span className="icon-tile">
              <Icon name="search" />
            </span>
            <p className="mt-3 text-sm font-semibold text-forest">No plans to show</p>
            <p className="mt-1 max-w-xs text-sm text-ink/60">
              {failed
                ? "Prices could not be loaded. Refresh the page to try again."
                : plans.length
                  ? "Try another network or plan type."
                  : "Data is not on sale right now. Please check back soon."}
            </p>
          </div>
        ) : (
          <>
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">Data plans and prices</caption>
              <thead className="bg-well text-xs text-ink/60">
                <tr>
                  <th scope="col" className="px-6 py-3 font-medium">Data</th>
                  <th scope="col" className="px-4 py-3 font-medium">Network</th>
                  <th scope="col" className="px-4 py-3 font-medium">Plan type</th>
                  <th scope="col" className="px-4 py-3 font-medium">Validity</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Price</th>
                  <th scope="col" className="px-6 py-3">
                    <span className="sr-only">Buy</span>
                  </th>
                </tr>
              </thead>
              <tbody key={view} className="rise-group">
                {visible.map((plan) => (
                  <tr key={plan.id} className="border-t border-line hover:bg-well/60">
                    <th scope="row" className="num px-6 py-3 text-base font-bold text-forest">
                      {formatSize(plan.sizeMb)}
                    </th>
                    <td className="px-4 py-3 text-sm text-forest">
                      <span className="flex items-center gap-2">
                        <span aria-hidden className={cn("h-2 w-2 rounded-full", carrierOf(plan.networkCode)?.dot)} />
                        {carrierOf(plan.networkCode)?.name ?? plan.networkName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-ink/72">{typeLabel(plan.type)}</td>
                    <td className="num px-4 py-3 text-sm text-ink/72">{validity(plan.validityDays)}</td>
                    <td className="num px-4 py-3 text-right text-base font-bold text-forest">
                      {formatNaira(plan.retailPrice)}
                    </td>
                    <td className="px-6 py-2 text-right">
                      <Link
                        href={buyHref(plan)}
                        aria-label={`Buy ${plan.name}`}
                        className="inline-flex h-9 items-center rounded-full border border-line-strong bg-card px-5 text-[13px] font-semibold text-forest transition hover:border-brand hover:bg-brand hover:text-white"
                      >
                        Buy
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul key={view} className="rise-group divide-y divide-line md:hidden">
              {visible.map((plan) => (
                <li key={plan.id}>
                  <Link
                    href={buyHref(plan)}
                    aria-label={`Buy ${plan.name} for ${formatNaira(plan.retailPrice)}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-well"
                  >
                    <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-full", carrierOf(plan.networkCode)?.dot)} />
                    <span className="min-w-0 flex-1">
                      <span className="num block text-base font-bold text-forest">
                        {formatSize(plan.sizeMb)}
                      </span>
                      <span className="block text-xs text-ink/60">
                        {/* The network is implied when the page or tab is locked to one. */}
                        {network === "ALL" &&
                          `${carrierOf(plan.networkCode)?.name ?? plan.networkName} · `}
                        {typeLabel(plan.type)} · {validity(plan.validityDays)}
                      </span>
                    </span>
                    <span className="num text-base font-bold text-forest">
                      {formatNaira(plan.retailPrice)}
                    </span>
                    <Icon name="chevron-right" size={18} className="shrink-0 text-ink/40" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {compact && !loading && (
        <div className="border-t border-line bg-card px-4 py-2 text-center sm:px-6">
          <Link
            href={slug ? `/rates/${slug}` : "/rates"}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover"
          >
            See all {carrierOf(network)?.name} plans
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      )}
    </div>
  );
}
