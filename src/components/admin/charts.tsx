"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Admin chart kit (DESIGN.md "Charts").
 * TrendChart · ChartLegend · ShareBar · BarList · Sparkline
 * Straight segments only, so a line never invents a peak or dips below its data.
 */

export type ChartSeries = {
  label: string;
  /** A CSS colour token, e.g. "var(--chart-1)". */
  color: string;
  /** One value per point; null leaves a gap. */
  values: (number | null)[];
};

export type ChartPoint = { key: string; label: string; fullLabel?: string };

/** Clean axis ticks that always include zero. */
function niceTicks(min: number, max: number, integers: boolean): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const span = hi - lo || 1;
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / pow;
  let step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * pow;
  if (integers) step = Math.max(1, Math.ceil(step));
  const ticks: number[] = [];
  const end = Math.ceil(hi / step - 1e-9);
  for (let i = Math.floor(lo / step + 1e-9); i <= end; i++) {
    ticks.push(Math.round(i * step * 1000) / 1000);
  }
  if (ticks.length < 2) ticks.push(step);
  return ticks;
}

function linePath(pts: ({ x: number; y: number } | null)[]) {
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  for (const p of pts) {
    if (p) run.push(p);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

const toD = (run: { x: number; y: number }[]) =>
  run.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

export function ChartLegend({
  items,
  shape = "line",
  className,
}: {
  items: { label: string; color: string; value?: ReactNode }[];
  shape?: "line" | "rect";
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/72", className)}>
      {items.map((s) => (
        <li key={s.label} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn("shrink-0", shape === "line" ? "h-0.5 w-3.5 rounded-[1px]" : "h-2.5 w-2.5 rounded-[3px]")}
            style={{ background: s.color }}
          />
          <span>{s.label}</span>
          {s.value != null ? <strong className="num font-semibold text-ink">{s.value}</strong> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Daily trend (line or columns) with crosshair, forest tooltip, keyboard access
 * (focus the plot, then arrow keys) and a table view of the same numbers.
 */
export function TrendChart({
  points,
  series,
  kind = "line",
  format,
  axisFormat,
  integers = false,
  height = 240,
  ariaLabel,
  emptyLabel = "No activity in this period",
  extra,
  className,
}: {
  points: ChartPoint[];
  series: ChartSeries[];
  kind?: "line" | "bar";
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  /** Counts: ticks stay whole numbers. */
  integers?: boolean;
  height?: number;
  ariaLabel: string;
  emptyLabel?: string;
  /** Extra tooltip and table columns that are context, not plotted. */
  extra?: { label: string; values: string[] }[];
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = points.length;
  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null);
  const hasData = n > 0 && all.some((v) => v !== 0);
  const axis = axisFormat ?? format;
  const ticks = hasData ? niceTicks(Math.min(0, ...all), Math.max(0, ...all), integers) : [0];
  const yMin = ticks[0];
  const yMax = hasData ? ticks[ticks.length - 1] : 1;

  const padL = Math.max(34, Math.max(...ticks.map((t) => axis(t).length)) * 6.6 + 10);
  const padR = 8;
  const padT = 10;
  const padB = 26;
  const plotW = Math.max(1, width - padL - padR);
  const plotH = height - padT - padB;
  const band = plotW / Math.max(1, n);
  const x = (i: number) =>
    kind === "bar" ? padL + band * (i + 0.5) : n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
  const y = (v: number) => padT + ((yMax - v) / (yMax - yMin || 1)) * plotH;
  const zeroY = y(0);
  const barW = Math.max(2, Math.min(24, band - 2));
  const stride = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 62))));
  const current = active != null && active < n ? active : null;

  function pick(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || !n) return;
    const rel = clientX - rect.left - padL;
    const idx = kind === "bar" ? Math.floor(rel / band) : Math.round((rel / plotW) * (n - 1));
    setActive(Math.max(0, Math.min(n - 1, idx)));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const from = current ?? n - 1;
    const next =
      e.key === "ArrowLeft" ? from - 1
      : e.key === "ArrowRight" ? from + 1
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : null;
    if (next != null) {
      e.preventDefault();
      setActive(Math.max(0, Math.min(n - 1, next)));
    } else if (e.key === "Escape") setActive(null);
  }

  const readout =
    current != null
      ? `${points[current].fullLabel ?? points[current].label}: ${series
          .map((s) => `${s.label} ${s.values[current] == null ? "no sales" : format(s.values[current]!)}`)
          .join(", ")}`
      : "";
  const tipLeft = current != null ? x(current) : 0;
  const flip = tipLeft > width / 2;

  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      {series.length > 1 ? <ChartLegend items={series} className="mb-2" /> : null}
      <div
        ref={wrapRef}
        role="group"
        aria-label={`${ariaLabel}. Use the arrow keys to read each day.`}
        tabIndex={hasData ? 0 : -1}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setActive((v) => v ?? n - 1);
        }}
        onBlur={() => setActive(null)}
        onPointerMove={(e) => hasData && pick(e.clientX)}
        onPointerDown={(e) => hasData && pick(e.clientX)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        className="relative w-full touch-pan-y select-none overflow-hidden rounded-lg"
        style={{ height }}
      >
        {width > 0 ? (
          <svg width={width} height={height} className="block" aria-hidden>
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={t === 0 && yMin < 0 ? "var(--line-strong)" : "var(--line)"}
                  strokeWidth="1"
                  shapeRendering="crispEdges"
                />
                <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="num fill-ink/65 text-[11px]">
                  {axis(t)}
                </text>
              </g>
            ))}

            {hasData && current != null && kind === "line" ? (
              <line x1={x(current)} x2={x(current)} y1={padT} y2={padT + plotH} stroke="var(--line-strong)" strokeWidth="1" />
            ) : null}

            {hasData && kind === "bar"
              ? series[0]?.values.map((v, i) => {
                  if (!v) return null;
                  const h = Math.max(1, zeroY - y(v));
                  const r = Math.min(4, h, barW / 2);
                  const l = x(i) - barW / 2;
                  return (
                    <path
                      className="grow-y [transform-box:fill-box]"
                      key={points[i].key}
                      d={`M${l} ${zeroY}V${zeroY - h + r}Q${l} ${zeroY - h} ${l + r} ${zeroY - h}H${l + barW - r}Q${l + barW} ${zeroY - h} ${l + barW} ${zeroY - h + r}V${zeroY}Z`}
                      fill={series[0].color}
                      opacity={current == null || current === i ? 1 : 0.45}
                    />
                  );
                })
              : null}

            {hasData && kind === "line"
              ? series.map((s, si) => {
                  const runs = linePath(
                    s.values.map((v, i) => (v == null ? null : { x: x(i), y: y(v) }))
                  );
                  return (
                    // Drawn once from the left; a refresh keeps the same element.
                    <g key={s.label} className="grow-x [transform-box:fill-box]">
                      {runs.map((run, ri) => (
                        <g key={ri}>
                          {si === 0 && run.length > 1 ? (
                            <path
                              d={`${toD(run)} L${run[run.length - 1].x} ${zeroY} L${run[0].x} ${zeroY} Z`}
                              fill={s.color}
                              opacity="0.1"
                            />
                          ) : null}
                          {run.length > 1 ? (
                            <path d={toD(run)} fill="none" stroke={s.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          ) : (
                            <circle cx={run[0].x} cy={run[0].y} r="4" fill={s.color} stroke="var(--card)" strokeWidth="2" />
                          )}
                        </g>
                      ))}
                      {current != null && s.values[current] != null ? (
                        <circle cx={x(current)} cy={y(s.values[current]!)} r="5" fill={s.color} stroke="var(--card)" strokeWidth="2" />
                      ) : null}
                    </g>
                  );
                })
              : null}

            {points.map((p, i) =>
              (n - 1 - i) % stride === 0 ? (
                <text
                  key={p.key}
                  x={x(i)}
                  y={height - 7}
                  textAnchor={kind === "line" && n > 1 && i === n - 1 ? "end" : kind === "line" && n > 1 && i === 0 ? "start" : "middle"}
                  className="num fill-ink/65 text-[11px]"
                >
                  {p.label}
                </text>
              ) : null
            )}
          </svg>
        ) : null}

        {!hasData ? (
          <p className="absolute inset-0 grid place-items-center pb-6 text-center text-[13px] text-ink/65">
            <span className="rounded-control bg-well px-3 py-1.5">{emptyLabel}</span>
          </p>
        ) : null}

        {hasData && current != null ? (
          <div
            aria-hidden
            className="on-forest pointer-events-none absolute top-1 z-10 w-max max-w-[220px] rounded-control bg-forest px-3 py-2 shadow-lift"
            style={
              width < 480
                ? // No room beside the line: slides along with it instead, never past an edge.
                  { left: tipLeft, transform: `translateX(${(-100 * tipLeft) / width}%)` }
                : flip
                  ? { right: width - tipLeft + 12 }
                  : { left: tipLeft + 12 }
            }
          >
            <p className="text-[11px] text-ink/72">{points[current].fullLabel ?? points[current].label}</p>
            <ul className="mt-1 space-y-0.5">
              {series.map((s) => (
                <li key={s.label} className="flex items-center gap-2 text-xs">
                  <span className="h-0.5 w-3 shrink-0 rounded-[1px]" style={{ background: s.color === "var(--chart-1)" ? "var(--moss-light)" : s.color }} />
                  <strong className="num text-[13px] font-semibold">
                    {s.values[current] == null ? "No sales" : format(s.values[current]!)}
                  </strong>
                  <span className="text-ink/72">{s.label}</span>
                </li>
              ))}
              {extra?.map((e) => (
                <li key={e.label} className="flex items-center gap-2 text-xs">
                  <span className="w-3 shrink-0" />
                  <strong className="num text-[13px] font-semibold">{e.values[current]}</strong>
                  <span className="text-ink/72">{e.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">{readout}</p>

      <details className="smooth-details group mt-1">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-xs font-semibold text-ink/65 hover:text-ink lg:min-h-8 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">View as table</span>
          <span className="hidden group-open:inline">Hide table</span>
        </summary>
        <div className="max-h-64 overflow-auto rounded-control bg-well [&_th]:!bg-well" tabIndex={0} role="region" aria-label={`${ariaLabel} table`}>
          <table className="data-table">
            <thead className="sticky top-0">
              <tr>
                <th scope="col">Day</th>
                {series.map((s) => (
                  <th key={s.label} scope="col" className="amount">{s.label}</th>
                ))}
                {extra?.map((e) => (
                  <th key={e.label} scope="col" className="amount">{e.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={p.key}>
                  <th scope="row">{p.fullLabel ?? p.label}</th>
                  {series.map((s) => (
                    <td key={s.label} className="amount num">
                      {s.values[i] == null ? "No sales" : format(s.values[i]!)}
                    </td>
                  ))}
                  {extra?.map((e) => (
                    <td key={e.label} className="amount num">{e.values[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/**
 * One whole split into parts: 8px bar with 2px gaps plus a legend.
 * Parts at zero or below draw nothing but stay in the legend.
 */
export function ShareBar({
  parts,
  format,
  className,
}: {
  parts: { label: string; value: number; color: string }[];
  format: (value: number) => string;
  className?: string;
}) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0);
  const share = (v: number) => (total > 0 ? (Math.max(0, v) / total) * 100 : 0);
  const summary = parts.map((p) => `${p.label} ${format(p.value)} (${share(p.value).toFixed(0)}%)`).join(", ");
  return (
    <div className={className}>
      <div role="img" aria-label={summary} className="flex h-3 w-full gap-0.5 overflow-hidden rounded-[4px] bg-well">
        {parts.map((p) =>
          p.value > 0 ? (
            <span
              key={p.label}
              title={`${p.label}: ${format(p.value)} (${share(p.value).toFixed(1)}%)`}
              className="grow-x h-full min-w-1"
              style={{ flexGrow: share(p.value), flexBasis: 0, background: p.color }}
            />
          ) : null
        )}
      </div>
      <ul className="mt-3 space-y-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-[13px]">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate text-ink/72">{p.label}</span>
            <span className="num shrink-0 font-semibold text-ink">{format(p.value)}</span>
            <span className="num w-10 shrink-0 text-right text-ink/65">{share(p.value).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars for named categories, value at the right of each row. */
export function BarList({
  rows,
  format,
  emptyLabel = "No data in this period",
}: {
  rows: { label: string; value: number; color?: string; note?: ReactNode }[];
  format: (value: number) => string;
  emptyLabel?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-ink/65">{emptyLabel}</p>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={r.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="shrink-0">
              <strong className="num font-semibold text-ink">{format(r.value)}</strong>
              {r.note != null ? <span className="num ml-2 text-xs text-ink/65">{r.note}</span> : null}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-[3px] bg-well" aria-hidden>
            <div
              className="grow-x h-full rounded-r-[4px]"
              style={{
                "--i": i,
                width: `${(Math.max(0, r.value) / max) * 100}%`,
                background: r.color ?? "var(--chart-1)",
              } as CSSProperties}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Decorative trend for stat tiles. Renders nothing without two points. */
export function Sparkline({
  values,
  inverse = false,
}: {
  values: number[];
  inverse?: boolean;
}) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const w = 76;
  const h = 28;
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => ({
    x: 3 + (i / (values.length - 1)) * (w - 6),
    y: 3 + ((max - v) / span) * (h - 6),
  }));
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="grow-x block">
      <path d={toD(pts)} fill="none" stroke={inverse ? "var(--moss-light)" : "var(--chart-1)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="3.5" fill={inverse ? "white" : "var(--chart-1)"} />
    </svg>
  );
}
