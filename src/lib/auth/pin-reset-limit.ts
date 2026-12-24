const HOUR_MS = 60 * 60 * 1000;

/** A code leads to a new PIN, so nobody gets to guess at many of them. */
const LIMITS = [
  { codes: 5, withinMs: HOUR_MS },
  { codes: 10, withinMs: 24 * HOUR_MS },
];

export const RESET_CODES_PER_DAY = 10;

/** Seconds until this account can get another reset code. `sentAt` is newest first. */
export function resetCodeWait(sentAt: number[], now = Date.now()): number {
  const waits = LIMITS.map(({ codes, withinMs }) => {
    const oldest = sentAt[codes - 1];
    return oldest === undefined ? 0 : Math.ceil((oldest + withinMs - now) / 1000);
  });
  return Math.max(0, ...waits);
}
