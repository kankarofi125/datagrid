import { getRedis } from "@/lib/redis";

export type RealtimeEvent = {
  type: string;
  payload?: Record<string, unknown>;
  at: string;
};

const channelKey = (channel: string) => `rt:ch:${channel}`;

function resolvePublishSecret(): string {
  return (
    process.env.REALTIME_WS_PUBLISH_SECRET?.trim() ||
    process.env.REALTIME_WS_SECRET?.trim() ||
    ""
  );
}

/**
 * Publish an event onto a Redis list channel (works with REST).
 * Subscribers: SSE /api/realtime/stream OR Fly/Railway WebSocket service.
 * Also fans out to the WS service if REALTIME_WS_INTERNAL_URL is set.
 */
export async function publishRealtime(
  channel: string,
  type: string,
  payload?: Record<string, unknown>
) {
  const event: RealtimeEvent = {
    type,
    payload,
    at: new Date().toISOString(),
  };

  let persisted = false;
  let seq: number | undefined;
  const redis = getRedis();
  if (redis) {
    try {
      const key = channelKey(channel);
      await redis.lpush(key, JSON.stringify(event));
      await redis.ltrim(key, 0, 99);
      await redis.expire(key, 60 * 60);
      seq = Number((await redis.incr(`rt:seq:${channel}`)) || 0);
      persisted = true;
    } catch (e) {
      console.warn("[realtime] redis publish failed", channel, e);
    }
  }

  // Push immediately to dedicated WebSocket service (Fly/Railway)
  const wsInternal = process.env.REALTIME_WS_INTERNAL_URL?.trim();
  const secret = resolvePublishSecret();
  if (wsInternal && secret) {
    try {
      await fetch(`${wsInternal.replace(/\/$/, "")}/publish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-realtime-secret": secret,
        },
        body: JSON.stringify({ channel, event, persisted, seq }),
        signal: AbortSignal.timeout(2500),
      });
    } catch (e) {
      console.warn("[realtime] ws fanout failed", e);
    }
  }
}

export async function getRealtimeSeq(channel: string): Promise<number> {
  const redis = getRedis();
  if (!redis) return 0;
  try {
    const n = await redis.get<number>(`rt:seq:${channel}`);
    return Number(n || 0);
  } catch {
    return 0;
  }
}

export async function readRealtimeEvents(
  channel: string,
  limit = 20
): Promise<RealtimeEvent[]> {
  const redis = getRedis();
  if (!redis) return [];
  try {
    const raw = await redis.lrange<string>(channelKey(channel), 0, limit - 1);
    return (raw || [])
      .map((item) => {
        try {
          return typeof item === "string"
            ? (JSON.parse(item) as RealtimeEvent)
            : (item as RealtimeEvent);
        } catch {
          return null;
        }
      })
      .filter(Boolean) as RealtimeEvent[];
  } catch {
    return [];
  }
}

/**
 * What a returning listener has not had yet. `lastId` is when we last said anything to it;
 * three seconds of grace cover what was published while that message was being made.
 */
export function missedSince(events: RealtimeEvent[], lastId: string | null): RealtimeEvent[] {
  const from = lastId ? Date.parse(lastId) - 3000 : NaN;
  return Number.isNaN(from) ? events : events.filter((ev) => Date.parse(ev.at) > from);
}

export function userChannel(userId: string) {
  return `user:${userId}`;
}

export function adminChannel() {
  return "admin:ops";
}

export function publicChannel() {
  return "public:grid";
}
