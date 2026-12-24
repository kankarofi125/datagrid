import { memo, useId, type CSSProperties } from "react";

/**
 * The ribbon art behind the sign-in title. Shared by the shell, the fold and the
 * loading skeleton, so it has no client-only code.
 */

/** Phone header height (includes the top safe area), set as `--hero`. */
export const AUTH_PANEL_ART =
  "lg:max-xl:[--dg-squeeze-panel:0.78] [@media(min-width:1024px)_and_(max-height:820px)]:[--dg-squeeze-panel:0.76]";
export const AUTH_HERO_SIZE = {
  tall: "[--hero:calc(clamp(236px,39svh,340px)+env(safe-area-inset-top,0px))] [@media(min-height:481px)_and_(max-height:720px)]:[--hero:calc(268px+env(safe-area-inset-top,0px))] [@media(min-height:481px)_and_(max-height:720px)]:[--dg-squeeze:0.72] [@media(max-height:480px)]:[--hero:calc(124px+env(safe-area-inset-top,0px))] [@media(max-height:480px)]:[--dg-squeeze:0.22]",
  short: "[--hero:calc(clamp(196px,28svh,250px)+env(safe-area-inset-top,0px))] [@media(max-height:480px)]:[--hero:calc(124px+env(safe-area-inset-top,0px))] [@media(max-height:480px)]:[--dg-squeeze-short:0.22]",
};
/** Column holding the art: full width on phones, left half on desktop. */
export const AUTH_ART_COLUMN =
  "pointer-events-none absolute inset-x-0 -top-2 lg:inset-y-0 lg:right-auto lg:w-1/2";
export const AUTH_ART_FRAME =
  "h-[calc(var(--hero)+8px)] lg:sticky lg:top-0 lg:h-dvh lg:min-h-[592px] lg:p-4 lg:pr-2";

/*
 * Each ribbon is the area below one curve, painted over the one before, so there
 * can never be a gap between two of them.
 */
const COLOURS: [string, string][] = [
  ["#102139", "#1a3356"],
  ["#1d3654", "#2b4a70"],
  ["#335170", "#5b82ad"],
  ["#64869f", "#a9bfd4"],
  ["#b9cbdd", "#eef4fa"],
  ["#ff6557", "#ff9c8c"],
  ["#c81c18", "#ff2a24"],
  ["#0c1b2e", "#13263f"],
];

const HEADER_EDGES = [
  "M-2 116C30 148 70 150 105 138C180 112 232 22 296 -14L392 -14",
  "M-2 136C30 168 75 174 125 160C212 136 268 26 392 14",
  "M-2 150C30 182 75 194 135 182C228 162 288 72 392 68",
  "M-2 165C35 198 85 210 145 200C238 184 296 112 392 112",
  "M-2 178C35 211 90 222 152 213C240 199 300 143 392 146",
  "M-2 184C35 217 90 229 156 221C243 207 302 157 392 162",
  "M-2 198C35 228 92 238 162 230C232 222 284 192 392 202",
  "M-2 210C50 244 112 243 182 232C252 221 300 207 392 228",
];

const PANEL_EDGES = [
  "M-2 112C50 148 102 138 160 102C210 70 240 20 292 -14L392 -14",
  "M-2 144C55 184 115 178 180 138C242 100 288 36 392 28",
  "M-2 166C60 208 125 204 195 166C262 128 308 74 392 66",
  "M-2 186C60 228 130 228 205 191C276 156 318 108 392 104",
  "M-2 202C60 244 136 248 216 214C290 182 328 137 392 137",
  "M-2 209C60 252 140 257 222 224C296 194 332 153 392 152",
  "M-2 224C64 266 146 276 232 248C304 224 338 192 392 192",
  "M-2 239C70 282 152 292 238 268C306 248 344 222 392 226",
];

/** Bottom edge of the phone header: a wave that opens onto the canvas. */
const HEADER_CLIP = "M-2 -20H392V298C332 288 272 296 212 312C142 331 72 346 -2 340Z";

const INTRO_CSS = `
@keyframes dg-ribbon-in{from{transform:translateY(var(--dg-rise))}}
.dg-ribbon-play{animation:dg-ribbon-in 620ms cubic-bezier(.16,1,.3,1) both}
.dg-ribbon-hold{transform:translateY(var(--dg-rise))}
@media (prefers-reduced-motion:reduce){.dg-ribbon-play{animation:none}.dg-ribbon-hold{transform:none}}`;

/* Memoised: a countdown on the page must not redraw the art. */
export const AuthWaves = memo(function AuthWaves({
  variant,
  short = false,
  intro = "none",
}: {
  variant: "header" | "panel";
  /** Header only: squeezes the ribbons up so a short header keeps its title on navy. */
  short?: boolean;
  /** `hold` shows the first intro frame (skeleton), `play` slides in from it. */
  intro?: "play" | "hold" | "none";
}) {
  const uid = `ipw${useId().replace(/\W/g, "")}`;
  const header = variant === "header";
  const edges = header ? HEADER_EDGES : PANEL_EDGES;
    const moves = intro !== "none";
  /* Ribbons stop just under the navy one. Run to the bottom, their colours
     would fringe every anti-aliased clip edge down there. */
  const under = header ? 256 : 304;

  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 390 345"
      preserveAspectRatio="none"
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      {moves && <style>{INTRO_CSS}</style>}
      <defs>
        {COLOURS.map(([from, to], i) => (
          <linearGradient key={i} id={`${uid}-${i}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        ))}
        {header && (
          <clipPath id={`${uid}-clip`}>
            <path d={HEADER_CLIP} />
          </clipPath>
        )}
      </defs>
      <g clipPath={header ? `url(#${uid}-clip)` : undefined}>
        <rect x="-2" y="-20" width="394" height="380" fill="#0c1b2e" />
        {/* The shell lowers these variables when the title needs more navy. */}
        <g
          style={{
            transform: `scale(1, ${
              !header
                ? "var(--dg-squeeze-panel, 0.95)"
                : short
                  ? "var(--dg-squeeze-short, 0.62)"
                  : "var(--dg-squeeze, 0.89)"
            })`,
          }}
        >
          {edges.map((edge, i) => (
            <path
              key={i}
              d={`${edge}V${i === edges.length - 1 ? 520 : under}H-2Z`}
              fill={`url(#${uid}-${i})`}
              className={moves ? `dg-ribbon-${intro}` : undefined}
              style={
                moves
                  ? ({ "--dg-rise": `-${8 + i * 3}px`, animationDelay: `${i * 12}ms` } as CSSProperties)
                  : undefined
              }
            />
          ))}
        </g>
      </g>
    </svg>
  );
});
