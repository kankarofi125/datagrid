"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

const PRESETS = [50000, 150000, 300000, 500000] as const;

export function MarginCalculator() {
  const [volume, setVolume] = useState(150000);
  const retail = 400;
  const reseller = 360;
  const units = Math.max(0, Math.floor(volume / retail));
  const margin = useMemo(() => units * (retail - reseller), [units]);

  return (
    <div className="surface flex h-full flex-col justify-between p-5 sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
            Reseller margin desk
          </p>
          <span className="rounded-full bg-amber/18 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-ink">
            WHOLESALE + API
          </span>
        </div>
        <h3 className="font-display mt-2 text-3xl text-ink">HOW AGENTS EARN.</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink/65">
          Wholesale pricing and reseller API keys unlock automatically as your
          volume grows. Slide your monthly GMV to preview the spread.
        </p>

        <div className="mt-5 grid grid-cols-4 gap-1.5" role="group" aria-label="Sample monthly volumes">
          {PRESETS.map((preset) => {
            const active = volume === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => setVolume(preset)}
                className={cn(
                  "pressable min-h-9 rounded-xl border font-mono-num text-[11px] font-semibold transition",
                  active
                    ? "border-green-deep bg-green-deep text-paper"
                    : "border-line bg-paper/75 text-ink/70 hover:border-green/40"
                )}
              >
                {formatNaira(preset, { compact: true })}
              </button>
            );
          })}
        </div>

        <label className="mt-4 block">
          <div className="flex items-center justify-between font-mono-num text-[10px] uppercase tracking-[0.14em] text-ink/55">
            <span>Monthly data volume</span>
            <span className="font-semibold text-ink">
              {formatNaira(volume, { compact: true })}
            </span>
          </div>
          <input
            type="range"
            min={10000}
            max={500000}
            step={5000}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="mt-2.5 h-2 w-full cursor-pointer accent-green"
          />
        </label>
      </div>

      <div className="mt-5 space-y-3">
        <div className="wallet-card rounded-2xl p-4 text-paper">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-amber">
                Est. monthly margin
              </p>
              <p className="font-mono-num mt-1 text-3xl font-bold tabular-nums text-paper">
                {formatNaira(margin, { compact: true })}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono-num text-[10px] uppercase tracking-wider text-paper/60">
                1GB units
              </p>
              <p className="font-mono-num mt-0.5 text-base font-semibold tabular-nums text-paper">
                {units.toLocaleString("en-NG")}
              </p>
            </div>
          </div>
          <p className="mt-3 border-t border-white/10 pt-2.5 font-mono-num text-[10px] text-paper/65">
            Based on ₦{retail} retail / ₦{reseller} wholesale on MTN 1GB SME
          </p>
        </div>

        <Link
          href="/signup"
          className="pressable flex min-h-11 items-center justify-center rounded-xl border border-green/25 bg-green/[0.07] text-xs font-semibold text-green transition hover:bg-green/[0.12]"
        >
          Start building toward Agent Tier →
        </Link>
      </div>
    </div>
  );
}
