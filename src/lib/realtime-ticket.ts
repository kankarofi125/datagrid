import { createHmac, randomBytes, timingSafeEqual } from "crypto";

export const REALTIME_TICKET_TTL_SEC = 60;
const MAX_TICKET_TTL_SEC = 300;
const PRIVATE_CHANNEL_RE = /^(?:user:[A-Za-z0-9_-]{4,64}|admin:ops)$/;

function resolveTicketSecret(): string {
  return (
    process.env.REALTIME_WS_TICKET_SECRET?.trim() ||
    process.env.REALTIME_WS_SECRET?.trim() ||
    ""
  );
}

export function canMintRealtimeTicket(): boolean {
  return resolveTicketSecret().length >= 16;
}

export function isValidPrivateChannel(channel: string): boolean {
  return PRIVATE_CHANNEL_RE.test(channel);
}

/**
 * Mint a short-lived HMAC-SHA256 channel-scoped ticket for the standalone
 * WebSocket gateway so the long-lived publish secret is never exposed to clients.
 */
export function mintRealtimeTicket(
  channel: string,
  ttlSec = REALTIME_TICKET_TTL_SEC
): string | null {
  const secret = resolveTicketSecret();
  if (secret.length < 16) return null;
  if (!isValidPrivateChannel(channel)) return null;

  const boundedTtl = Math.min(Math.max(Math.trunc(ttlSec), 15), MAX_TICKET_TTL_SEC);
  const exp = Math.floor(Date.now() / 1000) + boundedTtl;
  const payload = Buffer.from(
    JSON.stringify({
      ch: channel,
      exp,
      n: randomBytes(8).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");

  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyRealtimeTicket(
  ticket: string,
  expectedChannel: string
): boolean {
  const secret = resolveTicketSecret();
  if (secret.length < 16 || !ticket || ticket.length > 512) return false;
  if (!isValidPrivateChannel(expectedChannel)) return false;

  const dot = ticket.indexOf(".");
  if (dot <= 0 || dot !== ticket.lastIndexOf(".")) return false;
  const payloadB64 = ticket.slice(0, dot);
  const sigB64 = ticket.slice(dot + 1);

  const expectedSig = createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  const a = Buffer.from(sigB64, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { ch?: unknown; exp?: unknown };
    const nowSec = Math.floor(Date.now() / 1000);
    return (
      parsed.ch === expectedChannel &&
      typeof parsed.exp === "number" &&
      Number.isFinite(parsed.exp) &&
      parsed.exp > nowSec &&
      parsed.exp <= nowSec + MAX_TICKET_TTL_SEC + 30
    );
  } catch {
    return false;
  }
}
