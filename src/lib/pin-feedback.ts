/** What customers read about wrong PINs and locks. Used by the server and the pages. */

/** How long the first, second and every later lock lasts. */
export const LOCK_SECONDS = [15 * 60, 60 * 60, 24 * 60 * 60];

/** Rounded up, so nobody comes back too early. */
export function waitText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : [Math.ceil(minutes / 60), "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** "14:59", or "1:02:03" from an hour up. */
export function clockText(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export function pinWrongText(triesLeft: number): string {
  return triesLeft === 1
    ? "Incorrect PIN. 1 try left before your account locks."
    : `Incorrect PIN. ${triesLeft} tries left.`;
}

export function pinLockedText(seconds: number): string {
  return `Too many wrong PINs. Your account is locked for ${waitText(seconds)}.`;
}

/** The part of any refused request that is about the PIN. */
export type PinReply = {
  error?: string;
  code?: string;
  attemptsLeft?: number;
  retryAfterSec?: number;
};

export type PinProblem = {
  message: string;
  /** 0 while locked. */
  attemptsLeft: number;
  /** When a lock ends, in ms since 1970. */
  lockedUntil: number | null;
};

/** Null when the request was refused for another reason than a wrong PIN. */
export function readPinProblem(reply: PinReply, now = Date.now()): PinProblem | null {
  if (reply.code === "PIN_LOCKED") {
    const seconds = reply.retryAfterSec ?? 60;
    return {
      message: reply.error || pinLockedText(seconds),
      attemptsLeft: 0,
      lockedUntil: now + seconds * 1000,
    };
  }
  if (reply.code === "PIN_INVALID") {
    return { message: reply.error || "Incorrect PIN.", attemptsLeft: reply.attemptsLeft ?? 2, lockedUntil: null };
  }
  return null;
}
