import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Icons built like the mark: a solid shape with one lit piece. For places the customer
 * goes to (services, tabs, big tiles). Small functional signs (close, copy, chevrons)
 * are in Icon.tsx.
 *
 * In a drawing: `L` is the lit piece, `C` a cut-out in the colour of the tile behind.
 */
const L = "var(--glyph-lit)";
const C = "var(--glyph-cut)";

const GLYPHS = {
  home: (
    <>
      <path d="M13.2 3.6 4.2 11A3.4 3.4 0 0 0 3 13.6V25a4 4 0 0 0 4 4h18a4 4 0 0 0 4-4V13.6a3.4 3.4 0 0 0-1.2-2.6l-9-7.4a4.4 4.4 0 0 0-5.6 0Z" />
      <rect x="12" y="17" width="8" height="8" rx="2.5" fill={L} />
    </>
  ),
  buy: (
    <>
      <rect x="3" y="3" width="12" height="12" rx="3" />
      <rect x="17" y="3" width="12" height="12" rx="3" />
      <rect x="3" y="17" width="12" height="12" rx="3" />
      <rect x="17" y="17" width="12" height="12" rx="3" fill={L} />
    </>
  ),
  wallet: (
    <>
      <path d="M7.5 5h15A3.5 3.5 0 0 1 26 8.5V9h-1.5A5.5 5.5 0 0 0 19 14.5v4a5.5 5.5 0 0 0 5.5 5.5H28a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9.5A4.5 4.5 0 0 1 7.5 5Z" />
      <rect x="21" y="12" width="9" height="9" rx="2.8" fill={L} />
    </>
  ),
  activity: (
    <>
      <rect x="3" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="12.5" y="5" width="16.5" height="4.5" rx="2" />
      <rect x="3" y="12.8" width="6.5" height="6.5" rx="2" />
      <rect x="12.5" y="13.8" width="16.5" height="4.5" rx="2" />
      <rect x="3" y="21.5" width="6.5" height="6.5" rx="2" fill={L} />
      <rect x="12.5" y="22.5" width="11" height="4.5" rx="2" />
    </>
  ),
  insights: (
    <>
      <rect x="3" y="18" width="7" height="11" rx="2.2" />
      <rect x="12.5" y="10" width="7" height="19" rx="2.2" />
      <rect x="22" y="14" width="7" height="15" rx="2.2" />
      <rect x="22" y="3" width="7" height="7" rx="2.2" fill={L} />
    </>
  ),
  autopay: (
    <>
      <path d="M9 3a1.7 1.7 0 0 1 1.7 1.7V6h10.6V4.7a1.7 1.7 0 0 1 3.4 0V6A4.3 4.3 0 0 1 29 10.3v14.2a4.5 4.5 0 0 1-4.5 4.5h-17A4.5 4.5 0 0 1 3 24.5V10.3A4.3 4.3 0 0 1 7.3 6V4.7A1.7 1.7 0 0 1 9 3Z" />
      <rect x="8" y="11.5" width="6.5" height="5.5" rx="1.8" fill={C} />
      <rect x="17.5" y="11.5" width="6.5" height="5.5" rx="1.8" fill={C} />
      <rect x="8" y="19.5" width="6.5" height="5.5" rx="1.8" fill={C} />
      <rect x="17.5" y="19.5" width="6.5" height="5.5" rx="1.8" fill={L} />
    </>
  ),
  refer: (
    <>
      <path d="M4 15.5h24V25a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" />
      <rect x="2.5" y="8.5" width="27" height="5.5" rx="2" />
      <path d="M16 8.5C14.5 4 12.3 2.5 10.2 3.2 7.5 4.2 8.3 8 11 8.5Zm0 0c1.5-4.5 3.7-6 5.8-5.3 2.7 1 1.9 4.8-.8 5.3Z" />
      <rect x="13" y="8.5" width="6" height="20.5" fill={L} />
    </>
  ),
  agent: (
    <>
      <path d="m10.5 7.5-7 8.5 7 8.5M21.5 7.5l7 8.5-7 8.5" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="12.7" y="12.7" width="6.6" height="6.6" rx="2" fill={L} />
    </>
  ),
  help: (
    <>
      <path d="M8 3h16a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-6.5L11 29.3A1 1 0 0 1 9.4 28.5V24H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z" />
      <rect x="7.5" y="11" width="5" height="5" rx="1.5" fill={C} />
      <rect x="14" y="11" width="5" height="5" rx="1.5" fill={C} />
      <rect x="20.5" y="11" width="5" height="5" rx="1.5" fill={L} />
    </>
  ),
  settings: (
    <>
      <rect x="3" y="7.3" width="26" height="4" rx="2" />
      <rect x="3" y="20.7" width="26" height="4" rx="2" />
      <rect x="18" y="4" width="10.5" height="10.5" rx="3.2" fill={L} stroke={C} strokeWidth="2" />
      <rect x="4" y="17.4" width="10.5" height="10.5" rx="3.2" stroke={C} strokeWidth="2" />
    </>
  ),
  data: (
    <>
      <rect x="3" y="20" width="5.5" height="9" rx="2" />
      <rect x="10.2" y="14.5" width="5.5" height="14.5" rx="2" />
      <rect x="17.3" y="9" width="5.5" height="20" rx="2" />
      <rect x="24.5" y="3" width="5.5" height="26" rx="2" fill={L} />
    </>
  ),
  airtime: (
    <>
      <rect x="7" y="2" width="18" height="28" rx="5" />
      <rect x="11.5" y="6.5" width="9" height="9" rx="2.6" fill={L} />
      <rect x="13" y="23.5" width="6" height="2.6" rx="1.3" fill={C} />
    </>
  ),
  electricity: (
    <>
      <path d="M17.9 2.7 5.5 16.8a1.6 1.6 0 0 0 1.2 2.7h7l-1.9 8.6c-.3 1.6 1.6 2.6 2.7 1.4L26.7 16a1.6 1.6 0 0 0-1.2-2.7H18.7l2-9.2c.3-1.6-1.7-2.6-2.8-1.4Z" />
      <rect x="22.5" y="22" width="7" height="7" rx="2.2" fill={L} />
    </>
  ),
  cable: (
    <>
      <rect x="2" y="4" width="28" height="20" rx="5" />
      <rect x="9" y="26.3" width="14" height="3" rx="1.5" />
      <rect x="17.5" y="9" width="8" height="8" rx="2.4" fill={L} />
      <rect x="6.5" y="10" width="7.5" height="2.6" rx="1.3" fill={C} />
      <rect x="6.5" y="15" width="5" height="2.6" rx="1.3" fill={C} />
    </>
  ),
  pins: (
    <>
      <path d="M14.5 5.3 2.4 11.2a1.3 1.3 0 0 0 0 2.3l12.1 6a3.4 3.4 0 0 0 3 0l12.1-6a1.3 1.3 0 0 0 0-2.3L17.5 5.3a3.4 3.4 0 0 0-3 0Z" />
      <path d="M7 18.4v4.2c0 1 .5 1.9 1.4 2.4 4.7 2.9 9.5 2.9 13.2 1.1v-6l-3 1.5a5.6 5.6 0 0 1-5.1 0Z" />
      <rect x="24" y="18.5" width="5.5" height="9.5" rx="2" fill={L} />
    </>
  ),
  identity: (
    <>
      <rect x="2" y="5" width="28" height="22" rx="5" />
      <rect x="6.5" y="10" width="9" height="12" rx="2.6" fill={L} />
      <rect x="19" y="11.5" width="7" height="2.6" rx="1.3" fill={C} />
      <rect x="19" y="17" width="5" height="2.6" rx="1.3" fill={C} />
    </>
  ),
  bank: (
    <>
      <path d="M14.6 3.3 3.5 8.9A1.8 1.8 0 0 0 4.3 12.3h23.4a1.8 1.8 0 0 0 .8-3.4L17.4 3.3a3 3 0 0 0-2.8 0Z" />
      <rect x="5" y="14.2" width="5" height="9.3" rx="1.6" />
      <rect x="13.5" y="14.2" width="5" height="9.3" rx="1.6" fill={L} />
      <rect x="22" y="14.2" width="5" height="9.3" rx="1.6" />
      <rect x="3" y="25.5" width="26" height="4" rx="1.8" />
    </>
  ),
  send: (
    <>
      <path d="M27.3 3.2 4.4 9.8c-1.9.6-2.1 3.2-.3 4l8.6 4L16.7 27c.8 1.8 3.4 1.6 4-.3L28.8 4.7c.3-1-.6-1.8-1.5-1.5Z" />
      <rect x="3" y="21.5" width="7.5" height="7.5" rx="2.3" fill={L} />
    </>
  ),
  add: (
    <>
      <rect x="3" y="3" width="26" height="26" rx="7" />
      <path d="M16 9.5v13M9.5 16h13" stroke={C} strokeWidth="3.4" strokeLinecap="round" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof GLYPHS;

export function Glyph({
  name,
  size = 24,
  lit = true,
  cut = "var(--card)",
  className,
}: {
  name: GlyphName;
  size?: number;
  /** Off for places the customer is not at: the light comes on where they are. */
  lit?: boolean;
  /** Colour of what is behind it, for the cut-outs. */
  cut?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden
      focusable="false"
      className={cn("shrink-0", className)}
      style={
        {
          "--glyph-lit": lit ? "var(--lit, var(--brand))" : "color-mix(in oklab, currentColor 45%, transparent)",
          "--glyph-cut": cut,
        } as React.CSSProperties
      }
    >
      {GLYPHS[name]}
    </svg>
  );
}
