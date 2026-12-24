/** Naira formatting & safe monetary validation — kobo precision, en-NG locale */

export const MAX_WALLET_FUND_NGN = 5_000_000;
export const MAX_TRANSFER_NGN = 1_000_000;
export const MAX_AIRTIME_NGN = 100_000;
export const MAX_ELECTRICITY_NGN = 500_000;

const nairaFmt = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const nairaCompact = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatNaira(amount: number | string, opts?: { compact?: boolean }) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) return "₦0.00";
  return opts?.compact ? nairaCompact.format(n) : nairaFmt.format(n);
}

/** A price, with kobo only when it has any: "₦280", "₦279.50". */
export function formatPrice(amount: number): string {
  return formatNaira(amount, { compact: Number.isInteger(amount) });
}

export function formatNairaMono(amount: number | string) {
  return formatNaira(amount);
}

/** Convert Naira to integer kobo safely (returns NaN if non-finite). */
export function toKoboInt(amount: number): number {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return Number.NaN;
  return Math.round((amount + Math.sign(amount) * 1e-9) * 100);
}

/** Round to kobo (2 dp). Returns NaN if input is non-finite. */
export function toKoboSafe(amount: number): number {
  const kobo = toKoboInt(amount);
  if (!Number.isFinite(kobo)) return Number.NaN;
  return kobo / 100;
}

/** Parse and validate a positive finite Naira amount from unknown API input. */
export function parseStrictAmount(
  input: unknown,
  opts?: { min?: number; max?: number }
): number | null {
  let n: number;
  if (typeof input === "number") {
    n = input;
  } else if (typeof input === "string") {
    const cleaned = input.replace(/[₦,\s]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
    n = Number(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(n)) return null;
  const rounded = toKoboSafe(n);
  if (!Number.isFinite(rounded)) return null;
  // Reject sub-kobo precision drift if caller passed e.g. 50.004 as a number
  if (Math.abs(n - rounded) > 1e-6) return null;
  if (opts?.min !== undefined && rounded < opts.min) return null;
  if (opts?.max !== undefined && rounded > opts.max) return null;
  return rounded;
}

export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[₦,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return toKoboSafe(n);
}
