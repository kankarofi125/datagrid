"use client";

import { NETWORK_COLORS, type NetworkCode } from "@/lib/phone";
import { cn } from "@/lib/cn";

type Row = {
  code: NetworkCode;
  name: string;
  status: string;
  uptimePct: number;
};

const DEFAULT: Row[] = [
  { code: "MTN", name: "MTN", status: "OPERATIONAL", uptimePct: 99.7 },
  { code: "GLO", name: "Glo", status: "OPERATIONAL", uptimePct: 99.4 },
  { code: "AIRTEL", name: "Airtel", status: "OPERATIONAL", uptimePct: 99.6 },
  { code: "NINEMOBILE", name: "9mobile", status: "OPERATIONAL", uptimePct: 99.2 },
];

/** High-contrast status board for light marketing surfaces */
export function NetworkStatusBoard({
  networks = DEFAULT,
  variant = "card",
  className,
}: {
  networks?: Row[];
  variant?: "card" | "strip";
  className?: string;
}) {
  if (variant === "strip") {
    return (
      <div
        className={cn(
          "overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_18px_46px_-30px_rgba(14,33,26,.32)]",
          className
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-green-deep px-4 py-3 text-paper sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="pulse-dot h-2 w-2 rounded-full bg-amber" />
            <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/90 sm:text-[11px]">
              Live carrier routing telemetry
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/30 bg-amber/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber">
            ALL {networks.length} NETWORKS MONITORED
          </span>
        </div>

        <ul className="grid grid-cols-2 divide-x divide-y divide-line lg:grid-cols-4 lg:divide-y-0">
          {networks.map((n) => {
            const ok = n.status === "OPERATIONAL";
            const degraded = n.status === "DEGRADED";
            const uptime = Math.min(100, Math.max(0, Number(n.uptimePct) || 99));
            const dotColor = ok
              ? NETWORK_COLORS[n.code]
              : degraded
                ? "#FFB703"
                : "#E5484D";
            return (
              <li key={n.code} className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="pulse-dot h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: dotColor,
                        boxShadow: `0 0 0 4px ${dotColor}26`,
                      }}
                    />
                    <span className="truncate text-sm font-bold text-ink">
                      {n.name}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 font-mono-num text-[9px] font-semibold tracking-wider",
                      ok
                        ? "bg-green/10 text-green"
                        : degraded
                          ? "bg-amber/20 text-amber-ink"
                          : "bg-danger/10 text-danger"
                    )}
                  >
                    {ok ? "LIVE" : n.status}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
                    30d uptime
                  </span>
                  <span className="font-mono-num text-sm font-semibold tabular-nums text-ink">
                    {uptime.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${uptime}%`,
                      backgroundColor: ok ? "#168653" : dotColor,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_42px_-28px_rgba(4,41,28,0.3)]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 bg-green-deep px-4 py-3">
        <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper sm:text-[11px]">
          Network status board
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/20 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber">
          <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-amber" />
          LIVE
        </span>
      </div>
      <ul className="divide-y divide-line bg-white">
        {networks.map((n) => {
          const ok = n.status === "OPERATIONAL";
          const degraded = n.status === "DEGRADED";
          return (
            <li
              key={n.code}
              className="flex items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="pulse-dot h-3 w-3 shrink-0 rounded-full shadow-sm"
                  style={{
                    background: ok
                      ? NETWORK_COLORS[n.code]
                      : degraded
                        ? "#FFB703"
                        : "#E5484D",
                    boxShadow: `0 0 0 3px ${
                      ok
                        ? `${NETWORK_COLORS[n.code]}33`
                        : degraded
                          ? "#FFB70333"
                          : "#E5484D33"
                    }`,
                  }}
                />
                <span className="truncate text-sm font-semibold text-ink">{n.name}</span>
              </div>
              <div className="shrink-0 text-right">
                <div
                  className={cn(
                    "font-mono-num text-[10px] font-semibold tracking-wide sm:text-[11px]",
                    ok ? "text-green" : degraded ? "text-[#B45309]" : "text-danger"
                  )}
                >
                  {n.status}
                </div>
                <div className="font-mono-num text-[10px] text-ink/55 sm:text-[11px]">
                  {Number(n.uptimePct).toFixed(1)}% uptime
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
