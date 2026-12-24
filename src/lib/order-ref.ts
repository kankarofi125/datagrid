import { randomBytes } from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 unambiguous chars (5 bits each)

function randomCode(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] & 31];
  }
  return out;
}

/** DG-YYYYMMDD-XXXXXXXX (40 bits of randomness/day -> ~1.1T space) */
export function makeOrderRef(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `DG-${y}${m}${d}-${randomCode(8)}`;
}

export function makeIdempotencyKey(prefix = "idm") {
  return `${prefix}_${Date.now()}_${randomCode(12)}`;
}

/**
 * Still being worked on. An order is PENDING only for the moment before the wallet is
 * debited, so an old one was cut off and nothing more will happen to it.
 */
export function isOrderRunning(order: { status: string; createdAt: Date }): boolean {
  return (
    order.status === "PROCESSING" ||
    (order.status === "PENDING" && Date.now() - order.createdAt.getTime() < 2 * 60_000)
  );
}
