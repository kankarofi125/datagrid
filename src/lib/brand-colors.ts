/**
 * DataGrid colours for generated documents (receipts, PDFs, identity slips,
 * emails). Canvas, PDF and mail clients cannot read the CSS tokens in
 * globals.css, so the raw values live here and nowhere else.
 */
export const BRAND = {
  navy: "#0c1b2e",
  red: "#e0221e",
  /** Red used inside the iP mark (matches public/brand/datagrid-mark.svg). */
  markRed: "#ff2a24",
  white: "#ffffff",
  canvas: "#f9f8fa",
  well: "#f2f5f8",
  /** Solid equivalent of the `line` hairline on white. */
  line: "#e7e8ea",
  /** Secondary and small text on white. */
  muted: "#55616f",
  steel: "#335170",
  steelLight: "#a9bfd4",
  /** Raised areas and hairlines on navy. */
  navy3: "#1d3654",
  lineOnNavy: "rgba(255,255,255,0.12)",
} as const;

/** Colour of the phone's status bar, per theme: that of the bar at the top of the page. */
export const BROWSER_BAR = {
  /** `card` */
  page: { light: "#ffffff", dark: "#14273f" },
  /** The ribbon art on the sign-in pages. */
  wave: { light: "#0c1b2e", dark: "#0c1b2e" },
  /** `canvas` */
  canvas: { light: "#f9f8fa", dark: "#0c1b2e" },
} as const;

export type BrandTone = "success" | "warning" | "danger" | "neutral";

export const BRAND_TONES: Record<
  BrandTone,
  { text: string; soft: string; line: string; onNavy: string }
> = {
  success: { text: "#0b7a53", soft: "#e8f6ef", line: "#bfe3d2", onNavy: "#5fd6a4" },
  warning: { text: "#8f5400", soft: "#fff3dc", line: "#f2d9a6", onNavy: "#ffc56b" },
  danger: { text: "#a3123a", soft: "#fdeef2", line: "#f3c6d2", onNavy: "#ff9db3" },
  neutral: { text: "#335170", soft: "#eaf0f6", line: "#ccd9e6", onNavy: "#a9bfd4" },
};

/** `#rrggbb` to the 0-1 triplet used by PDF colour operators. */
export function pdfRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
