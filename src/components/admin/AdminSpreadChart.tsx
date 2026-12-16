"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

export type DailySpreadPoint = {
  date: string;
  label: string;
  gmv: number;
  cost: number;
  revenue: number;
  orders: number;
  failed: number;
};

type ChartMode = "profit" | "sales" | "margin";

function formatShortAxis(value: number, isPct = false): string {
  if (isPct) return `${value.toFixed(0)}%`;
  if (value >= 1_000_000) return `₦${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `₦${Math.round(value / 1_000)}k`;
  return `₦${Math.round(value)}`;
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/**
 * 2026 interactive Cashflow & Spread Performance chart:
 * Layered subtle volume bars behind a luminous emerald smooth spline
 * with dark frosted hover/tap tooltip.
 */
export function AdminSpreadChart({
  daily,
  compact = false,
}: {
  daily: DailySpreadPoint[];
  compact?: boolean;
}) {
  const [mode, setMode] = useState<ChartMode>("profit");
  const [hovered, setHovered] = useState<number | null>(null);
  const gradId = useId();
  const plotWrapRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(
    compact ? 360 : 680
  );

  useEffect(() => {
    const el = plotWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setContainerWidth(next);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const safeDaily = useMemo(
    () =>
      daily.length > 0
        ? daily
        : [
            {
              date: new Date().toISOString().slice(0, 10),
              label: "Today",
              gmv: 0,
              cost: 0,
              revenue: 0,
              orders: 0,
              failed: 0,
            },
          ],
    [daily]
  );

  // Default highlight to the highest-value day or latest day so the chart feels alive immediately
  const defaultActiveIdx = useMemo(() => {
    let best = safeDaily.length - 1;
    let bestVal = -Infinity;
    safeDaily.forEach((d, idx) => {
      const v =
        mode === "profit"
          ? d.revenue
          : mode === "sales"
            ? d.gmv
            : d.gmv > 0
              ? (d.revenue / d.gmv) * 100
              : 0;
      if (v > bestVal) {
        bestVal = v;
        best = idx;
      }
    });
    return best;
  }, [safeDaily, mode]);

  const activeIdx = hovered ?? defaultActiveIdx;
  const active = safeDaily[activeIdx] || safeDaily[safeDaily.length - 1];

  const width = Math.max(280, containerWidth);
  const isNarrow = width < 460;
  const height = compact ? 184 : isNarrow ? 196 : 236;
  const padLeft = isNarrow ? 50 : 58;
  const padRight = 12;
  const padTop = 18;
  const padBottom = 26;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = height - padTop - padBottom;

  const seriesValues = useMemo(
    () =>
      safeDaily.map((d) =>
        mode === "profit"
          ? Math.max(0, d.revenue)
          : mode === "sales"
            ? Math.max(0, d.gmv)
            : d.gmv > 0
              ? Math.max(0, (d.revenue / d.gmv) * 100)
              : 0
      ),
    [safeDaily, mode]
  );

  const maxLine = Math.max(mode === "margin" ? 10 : 100, ...seriesValues) * 1.16;
  const maxBar = Math.max(100, ...safeDaily.map((d) => d.gmv)) * 1.15;

  const points = useMemo(() => {
    const n = safeDaily.length;
    return seriesValues.map((v, i) => {
      const x =
        n <= 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW;
      const y = padTop + plotH - (v / maxLine) * plotH;
      return { x, y };
    });
  }, [seriesValues, safeDaily.length, padLeft, plotW, padTop, plotH, maxLine]);

  const linePath = useMemo(() => buildSmoothPath(points), [points]);
  const areaPath = useMemo(() => {
    if (points.length === 0) return "";
    const first = points[0];
    const last = points[points.length - 1];
    const baseline = padTop + plotH;
    return `${linePath} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`;
  }, [linePath, points, padTop, plotH]);

  const activePt = points[activeIdx] || points[points.length - 1];
  const barW = Math.max(
    4,
    Math.min(18, (plotW / Math.max(safeDaily.length, 1)) * 0.45)
  );
  const ticks = [0, 0.33, 0.66, 1].map((t) => maxLine * t);
  const maxLabels = isNarrow ? 4 : compact ? 5 : 7;
  const labelStride = Math.max(1, Math.ceil(safeDaily.length / maxLabels));

  const activeMarginPct =
    active && active.gmv > 0 ? (active.revenue / active.gmv) * 100 : 0;

  function pickIndexFromPointer(clientX: number, svg: SVGSVGElement) {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padLeft, Math.min(width - padRight, relX));
    const ratio = (clamped - padLeft) / Math.max(1, plotW);
    const idx = Math.round(ratio * Math.max(0, safeDaily.length - 1));
    setHovered(Math.max(0, Math.min(safeDaily.length - 1, idx)));
  }

  return (
    <div className="erp-card p-3.5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink lg:text-base">
            {compact ? "Daily Spread" : "Cashflow & Spread Performance"}
          </h3>
          {!compact ? (
            <p className="mt-0.5 text-xs text-ink/52 lg:text-[13px]">
              Hover or drag across any day to inspect sales, provider cost, and net spread
            </p>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Chart metric mode"
          className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-[#f4f3ee] p-0.5"
        >
          {(
            [
              ["profit", compact ? "Profit" : "Net Profit"],
              ["sales", compact ? "Sales" : "Sales vs Cost"],
              ...(compact ? [] : [["margin", "Margin %"]]),
            ] as [ChartMode, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={cn(
                "min-h-8 shrink-0 whitespace-nowrap rounded-[10px] px-3 py-1 text-[11px] font-semibold transition-all sm:text-xs",
                mode === key
                  ? "bg-[#062419] text-white shadow-xs"
                  : "text-ink/58 hover:text-ink"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive SVG Canvas — measured 1:1 CSS pixels so labels never shrink on phones */}
      <div ref={plotWrapRef} className="relative mt-3.5 sm:mt-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="block h-auto w-full touch-pan-y select-none"
          role="img"
          aria-label="Daily net profit and sales trend chart"
          onMouseLeave={() => setHovered(null)}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse" || e.buttons > 0) {
              pickIndexFromPointer(e.clientX, e.currentTarget);
            }
          }}
          onPointerDown={(e) => pickIndexFromPointer(e.clientX, e.currentTarget)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#168653" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#168653" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal dashed gridlines & Y ticks */}
          {ticks.map((val, idx) => {
            const y = padTop + plotH - (val / maxLine) * plotH;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(14,33,26,0.07)"
                  strokeDasharray={idx === 0 ? undefined : "3 4"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="font-mono-num fill-ink/48 text-[11px]"
                >
                  {formatShortAxis(val, mode === "margin")}
                </text>
              </g>
            );
          })}

          {/* Subtle rounded background volume bars */}
          {safeDaily.map((d, i) => {
            const pt = points[i];
            const barH = Math.max(
              2,
              (Math.max(0, d.gmv) / maxBar) * (plotH * 0.48)
            );
            const isSel = i === activeIdx;
            return (
              <rect
                key={`bar-${d.date}`}
                x={pt.x - barW / 2}
                y={padTop + plotH - barH}
                width={barW}
                height={barH}
                rx={3}
                fill={
                  isSel
                    ? "rgba(22, 134, 83, 0.22)"
                    : "rgba(14, 33, 26, 0.065)"
                }
              />
            );
          })}

          {/* Area & smooth emerald spline */}
          {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke="#168653"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Active vertical crosshair + glowing point */}
          {activePt ? (
            <g>
              <line
                x1={activePt.x}
                y1={padTop}
                x2={activePt.x}
                y2={padTop + plotH}
                stroke="rgba(22,134,83,0.38)"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r="7.5"
                fill="rgba(22,134,83,0.18)"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r="4"
                fill="#168653"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </g>
          ) : null}

          {/* X-axis date ticks */}
          {safeDaily.map((d, i) => {
            const isFirst = i === 0;
            const isLast = i === safeDaily.length - 1;
            if (!isFirst && !isLast && i % labelStride !== 0) return null;
            if (
              !isLast &&
              safeDaily.length > 2 &&
              i > safeDaily.length - 1 - Math.ceil(labelStride * 0.6)
            ) {
              return null;
            }
            return (
              <text
                key={`lbl-${d.date}`}
                x={points[i].x}
                y={height - 6}
                textAnchor={isFirst ? "start" : isLast ? "end" : "middle"}
                className={cn(
                  "font-mono-num text-[11px]",
                  i === activeIdx ? "fill-ink font-semibold" : "fill-ink/48"
                )}
              >
                {d.label}
              </text>
            );
          })}
        </svg>

        {/* Sleek dark frosted inspector bar synced to hovered/selected day */}
        {active ? (
          <div className="mt-3 flex flex-col gap-2 rounded-xl bg-[#072419] px-3.5 py-2.5 text-paper shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#34d399]" />
              <span className="font-mono-num text-xs font-semibold text-white">
                {active.date}
              </span>
              <span className="font-mono-num text-[11px] text-paper/55">
                · {active.orders} delivered
              </span>
            </div>
            <div className="font-mono-num grid w-full grid-cols-3 gap-2 text-[11px] tabular-nums sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-x-4 sm:text-xs">
              <span className="min-w-0 truncate text-paper/65">
                Paid{" "}
                <strong className="font-semibold text-white">
                  {formatNaira(active.gmv, { compact: true })}
                </strong>
              </span>
              <span className="min-w-0 truncate text-paper/65">
                Cost{" "}
                <strong className="font-semibold text-paper/85">
                  {formatNaira(active.cost, { compact: true })}
                </strong>
              </span>
              <span className="min-w-0 truncate font-semibold text-[#4ade80]">
                {active.revenue >= 0 ? "+" : "−"}
                {formatNaira(Math.abs(active.revenue), { compact: true })}{" "}
                <span className="hidden sm:inline">
                  ({activeMarginPct.toFixed(1)}%)
                </span>
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Tiny inline sparkline used inside KPI bento cards. */
export function InlineSparkline({
  values,
  tone = "emerald",
  className,
}: {
  values: number[];
  tone?: "emerald" | "slate" | "bright";
  className?: string;
}) {
  const safe = values.length >= 2 ? values : [0, 0, 1, 1];
  const max = Math.max(1, ...safe);
  const min = Math.min(0, ...safe);
  const span = Math.max(1, max - min);
  const w = 72;
  const h = 26;
  const pts = safe.map((v, i) => ({
    x: (i / (safe.length - 1)) * (w - 4) + 2,
    y: h - 3 - ((v - min) / span) * (h - 6),
  }));
  const d = buildSmoothPath(pts);
  const stroke =
    tone === "bright" ? "#4ade80" : tone === "emerald" ? "#168653" : "#7c8c84";

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={cn("h-6 w-14 shrink-0 overflow-visible xl:w-[72px]", className)}
      aria-hidden
    >
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 10-bar live uptime micro-sparkbar for VTU Provider Rails. */
export function UptimeSparkBars({
  status,
  count = 10,
}: {
  status: string;
  count?: number;
}) {
  const heights = [62, 85, 72, 95, 78, 100, 88, 70, 92, 84, 76, 94];
  return (
    <span
      className="inline-flex h-4 items-end gap-[2.5px]"
      aria-label={`Rail status ${status.toLowerCase()}`}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const isLast = idx === count - 1;
        const barColor =
          status === "HEALTHY"
            ? "bg-[#168653]"
            : status === "DEGRADED"
              ? isLast || idx === count - 2
                ? "bg-danger"
                : "bg-amber"
              : status === "IDLE"
                ? "bg-amber/75"
                : "bg-ink/20";
        return (
          <span
            key={idx}
            className={cn("w-[3px] rounded-full", barColor)}
            style={{ height: `${heights[idx % heights.length]}%` }}
          />
        );
      })}
    </span>
  );
}

/** Color-coded Nigerian network / biller micro-dot for instant order scanning. */
export function ServiceMicroBadge({
  service,
  networkCode,
}: {
  service: string;
  networkCode?: string | null;
}) {
  const net = (networkCode || "").toUpperCase();
  let color = "bg-[#168653]";
  let title = service;

  if (net.includes("MTN")) {
    color = "bg-[#f5b800]";
    title = "MTN";
  } else if (net.includes("AIRTEL")) {
    color = "bg-[#e4002b]";
    title = "Airtel";
  } else if (net.includes("GLO")) {
    color = "bg-[#2fb344]";
    title = "Glo";
  } else if (net.includes("9MOBILE") || net.includes("ETISALAT")) {
    color = "bg-[#008751]";
    title = "9mobile";
  } else if (service === "ELECTRICITY") {
    color = "bg-[#f2a63d]";
    title = "Electricity";
  } else if (service === "CABLE") {
    color = "bg-[#2563eb]";
    title = "Cable TV";
  } else if (service === "EXAM_PIN") {
    color = "bg-[#7c3aed]";
    title = "Exam PIN";
  } else if (service === "WALLET_FUND") {
    color = "bg-[#168653]";
    title = "Wallet";
  }

  return (
    <span
      title={title}
      className={cn(
        "inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white shadow-xs",
        color
      )}
    />
  );
}
