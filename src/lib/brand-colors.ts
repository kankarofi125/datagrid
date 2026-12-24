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

/** The state of an order: done, waiting, went wrong, or closed without a sale. */
export type BrandTone = "success" | "warning" | "danger" | "neutral";

export const BRAND_TONES: Record<BrandTone, { text: string; soft: string; onForest: string }> = {
  success: { text: "#0a7444", soft: "#dcf3e6", onForest: "#78e2ab" },
  warning: { text: "#22509b", soft: "#e2ebfa", onForest: "#a9c6f8" },
  danger: { text: "#bd1e2c", soft: "#fde7e8", onForest: "#ffa3a3" },
  neutral: { text: "#4d5953", soft: "#e7ede6", onForest: "#a8cbb9" },
};

/** The top of a receipt takes the colour of what happened, so one that is not paid for is never taken for one that is. */
export const RECEIPT_TOPS: Record<
  BrandTone,
  {
    tile: string;
    ink: string;
    quiet: string;
    line: string;
    /** The faint mark in the corner; on forest only. */
    squares?: string;
    state: string;
    stamp: string;
    sign: string;
  }
> = {
  success: { tile: "#0b2e1f", ink: "#ffffff", quiet: "#a8cbb9", line: "#2d4b3e", squares: "#18392b", state: "#78e2ab", stamp: "#78e2ab", sign: "#0b2e1f" },
  warning: { tile: "#e2ebfa", ink: "#07170f", quiet: "#4d5953", line: "#ccd6e3", state: "#22509b", stamp: "#22509b", sign: "#ffffff" },
  danger: { tile: "#fde7e8", ink: "#07170f", quiet: "#4d5953", line: "#e4d2d2", state: "#bd1e2c", stamp: "#bd1e2c", sign: "#ffffff" },
  neutral: { tile: "#d8e2d7", ink: "#07170f", quiet: "#4d5953", line: "#c3cdc2", state: "#07170f", stamp: "#07170f", sign: "#ffffff" },
};

/** The sign on a receipt's stamp, on a square of 24. Only M, L and C, which the PDF writer understands. */
export const STAMP_SIGNS: Record<BrandTone, string> = {
  success: "M5.5 12.5 L10 17 L18.5 7.5",
  // The stamp is the clock's face: these are its hands.
  warning: "M12 5.5 L12 12.5 L16.5 15.5",
  danger: "M7 7 L17 17 M17 7 L7 17",
  neutral: "M9.5 5 L5 9.5 L9.5 14 M5 9.5 L14 9.5 C17 9.5 19 11.6 19 14.2 C19 16.9 17 19 14 19 L10.5 19",
};

/** `#rrggbb` to the 0-1 triplet used by PDF colour operators. */
export function pdfRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
