"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Picker } from "@/components/ui/Picker";

type PlanRow = {
  id: string;
  name: string;
  type: string;
  sizeMb: number;
  validityDays: number;
  retailPrice: number;
  networkCode: string;
  networkName: string;
  networkColor: string;
};

const NETWORKS = ["ALL", "MTN", "GLO", "AIRTEL", "NINEMOBILE"] as const;
const CATEGORIES = ["ALL", "SME", "CG", "SME2", "GIFTING"] as const;

const NETWORK_DOTS: Record<string, string> = {
  MTN: "#ffcc00",
  GLO: "#3dae2b",
  AIRTEL: "#e4002b",
  NINEMOBILE: "#00a94f",
};

const TYPE_STYLES: Record<string, string> = {
  SME: "bg-green/10 text-green",
  CG: "bg-amber/15 text-amber",
  SME2: "bg-green-deep/10 text-green-deep",
  GIFTING: "bg-ink/[0.06] text-ink/70",
};

export function RateBoard({ lockedNetwork }: { lockedNetwork?: string }) {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  // lockedNetwork is static per page — initial state only, no sync effect.
  const [network, setNetwork] = useState<string>(lockedNetwork || "ALL");
  const [category, setCategory] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/catalog/plans")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setPlans((d.plans || []) as PlanRow[]);
      })
      .catch(() => {})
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
    return list;
  }, [plans, network, category]);

  // Derived, never synced: falls back to the first option when the filter moves.
  const selected =
    filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="surface overflow-hidden">
      <div className="wallet-card flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <h3 className="font-display text-xl text-paper">RATE BOARD</h3>
          <p className="mt-0.5 font-mono-num text-[10px] text-paper/65">
            Compare retail bundles across Nigerian carriers
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber/30 bg-amber/15 px-2.5 py-1 font-mono-num text-[10px] font-semibold tracking-wider text-amber">
          <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-amber" />
          LIVE PRICING
        </span>
      </div>

      {!lockedNetwork && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-line px-4 py-3">
          {NETWORKS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={network === n}
              onClick={() => setNetwork(n)}
              className={cn(
                "pressable inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 font-mono-num text-xs font-semibold tracking-wide transition",
                network === n
                  ? "border-green bg-green text-white shadow-[0_6px_14px_-8px_rgba(22,134,83,.8)]"
                  : "border-line bg-paper/70 text-ink/72 hover:border-green/40"
              )}
            >
              {NETWORK_DOTS[n] && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: NETWORK_DOTS[n] }}
                  aria-hidden
                />
              )}
              {n === "NINEMOBILE" ? "9MOBILE" : n}
            </button>
          ))}
        </div>
      )}

      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-3">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={cn(
              "pressable font-mono-num min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold tracking-wide transition",
              category === c
                ? "border-green-deep bg-green-deep text-white"
                : "border-line bg-paper/70 text-ink/68 hover:border-green/40"
            )}
          >
            {c === "ALL" ? "All types" : c}
          </button>
        ))}
      </div>

      <div className="space-y-3 p-4">
        <Picker
          label="Plan"
          value={selected?.id ?? ""}
          placeholder={filtered.length ? "Select a plan…" : "No plans for this filter"}
          options={filtered.map((p) => ({
            value: p.id,
            label: `${network === "ALL" ? `${p.networkName} · ` : ""}${p.name}`,
            meta: `${p.type} · ${p.validityDays} days validity`,
            price: formatNaira(p.retailPrice),
          }))}
          onChange={setSelectedId}
          disabled={loading || filtered.length === 0}
          hint={
            loading
              ? "Loading live rates…"
              : `${filtered.length} plan${filtered.length === 1 ? "" : "s"}${
                  network !== "ALL" ? ` · ${network}` : ""
                }${category !== "ALL" ? ` · ${category}` : ""}`
          }
        />

        {selected && (
          <div
            className="edge-card flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-3"
            style={{
              borderLeftWidth: 4,
              borderLeftColor: selected.networkColor || undefined,
            }}
          >
            <div className="min-w-0">
              <p className="font-mono-num flex items-center gap-1.5 text-[11px] text-ink/50">
                <span
                  className={cn(
                    "rounded px-1.5 py-px text-[10px] font-semibold tracking-wide",
                    TYPE_STYLES[selected.type] || "bg-ink/[0.06] text-ink/70"
                  )}
                >
                  {selected.type}
                </span>
                {selected.validityDays} days validity
              </p>
              <p className="font-mono-num mt-1 text-2xl font-semibold text-green tabular-nums">
                {formatNaira(selected.retailPrice)}
              </p>
            </div>
            <Link
              href={`/services?service=data&planId=${selected.id}`}
              className="font-mono-num shrink-0 rounded-xl bg-green px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#007a49]"
            >
              Buy
            </Link>
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <p className="py-2 text-center text-sm text-ink/50">
            No plans for this filter. Try another network or type.
          </p>
        )}
      </div>
    </div>
  );
}
