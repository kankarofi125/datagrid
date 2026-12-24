/**
 * DataGrid colours for generated documents (receipts, PDFs, identity slips,
 * emails). Canvas, PDF and mail clients cannot read the CSS tokens in
 * globals.css, so the raw values live here and nowhere else.
 */
export const BRAND = {
  forest: "#0b2e1f",
  /** Raised areas and hairlines on forest. */
  forest3: "#1a523a",
  lineOnForest: "rgba(255,255,255,0.14)",
  /** The lit square. Always with `ink` on it: white words cannot be read on amber. */
  amber: "#ffb11a",
  ink: "#07170f",
  /** Links and emphasis on white. */
  green: "#0a6b45",
  white: "#ffffff",
  canvas: "#e7ede6",
  well: "#f0f4ef",
  /** Solid equivalent of the `line` hairline on white. */
  line: "#e6e8e7",
  /** Secondary and small text on white. */
  muted: "#4d5953",
  moss: "#3b6350",
  mossLight: "#a8cbb9",
} as const;

/**
 * The mark on a square of 304: four squares of 140, corners of 30, 24 apart. The last
 * one is lit. public/brand/*.svg, the app icons and the PDF writer all use this drawing.
 */
export const MARK = {
  size: 304,
  square: 140,
  radius: 30,
  at: [
    [0, 0],
    [164, 0],
    [0, 164],
    [164, 164],
  ],
} as const;

/** Colour of the phone's status bar, per theme: that of the top of the page. */
export const BROWSER_BAR = {
  /** `canvas` */
  page: { light: "#e7ede6", dark: "#06100b" },
} as const;

export type BrandTone = "success" | "warning" | "danger" | "neutral";

export const BRAND_TONES: Record<
  BrandTone,
  { text: string; soft: string; line: string; onForest: string }
> = {
  success: { text: "#0a7444", soft: "#dcf3e6", line: "#b4dfc7", onForest: "#78e2ab" },
  warning: { text: "#a3440a", soft: "#ffead9", line: "#f5cbaa", onForest: "#ffb98a" },
  danger: { text: "#bd1e2c", soft: "#fde7e8", line: "#f3c0c4", onForest: "#ffa3a3" },
  neutral: { text: "#22509b", soft: "#e2ebfa", line: "#bcd0f0", onForest: "#a9c6f8" },
};

/** `#rrggbb` to the 0-1 triplet used by PDF colour operators. */
export function pdfRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
