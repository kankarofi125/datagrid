import { adminGate } from "@/lib/admin";
import { requireUser } from "@/lib/auth/session";
import {
  adminChannel,
  getRealtimeSeq,
  missedSince,
  publicChannel,
  readRealtimeEvents,
  userChannel,
  type RealtimeEvent,
} from "@/lib/realtime";
import { redisEnabled } from "@/lib/redis";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_STREAM_MS = 55_000;

function eventKey(ev: RealtimeEvent): string {
  return `${ev.at}:${ev.type}:${JSON.stringify(ev.payload || {})}`;
}

/**
 * SSE stream — realtime channel for clients (Vercel-compatible).
 * Query: ?channel=me | user:ID | admin:ops | public:grid
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawChannel = (searchParams.get("channel") || publicChannel()).trim();

  let channel: string;
  if (rawChannel === publicChannel()) {
    channel = publicChannel();
  } else if (rawChannel === "me") {
    const session = await requireUser({ allowWithoutPin: true });
    if (!session?.userId) {
      return new Response("Unauthorized", { status: 401 });
    }
    channel = userChannel(session.userId);
  } else if (rawChannel.startsWith("user:")) {
    const session = await requireUser({ allowWithoutPin: true });
    const uid = rawChannel.slice(5);
    if (!session?.userId || session.userId !== uid) {
      return new Response("Unauthorized", { status: 401 });
    }
    channel = userChannel(session.userId);
  } else if (rawChannel === adminChannel()) {
    const { error } = await adminGate();
    if (error) return error;
    channel = adminChannel();
  } else {
    return new Response("Invalid channel", { status: 400 });
  }

  const encoder = new TextEncoder();
  let closed = false;
  let ticking = false;
  let lastSeq = await getRealtimeSeq(channel);
  const seen = new Set<string>();
  let interval: ReturnType<typeof setInterval> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    req.signal.removeEventListener("abort", cleanup);
    try {
      streamController?.close();
    } catch {
      /* stream already closed */
    }
  };

  const trackSeen = (id: string) => {
    seen.add(id);
    if (seen.size > 200) {
      const first = seen.values().next().value;
      if (first) seen.delete(first);
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            // The browser hands the last id back when it calls again, a minute later.
            encoder.encode(`id: ${new Date().toISOString()}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          cleanup();
        }
      };

      send("ready", {
        channel,
        redis: redisEnabled(),
        at: new Date().toISOString(),
      });

      const tick = async () => {
        if (closed || ticking) return;
        ticking = true;
        try {
          const seq = await getRealtimeSeq(channel);
          if (closed) return;
          if (seq !== lastSeq) {
            lastSeq = seq;
            send("seq", { seq });
            const events = await readRealtimeEvents(channel, 15);
            if (closed) return;
            for (const ev of events.reverse()) {
              const id = eventKey(ev);
              if (seen.has(id)) continue;
              trackSeen(id);
              send("event", ev);
            }
          } else {
            send("ping", { t: Date.now(), redis: redisEnabled() });
          }
        } catch {
          send("error", { message: "poll failed" });
        } finally {
          ticking = false;
        }
      };

      // Initial backlog — record IDs in `seen` so the first poll won't duplicate them
      void (async () => {
        const events = await readRealtimeEvents(channel, 15);
        if (closed) return;
        const missed = new Set(missedSince(events, req.headers.get("last-event-id")));
        for (const ev of events.reverse()) {
          const id = eventKey(ev);
          if (seen.has(id)) continue;
          trackSeen(id);
          if (missed.has(ev)) send("event", ev);
        }
      })();

      interval = setInterval(() => void tick(), 2000);
      maxTimer = setTimeout(cleanup, MAX_STREAM_MS);
      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-cache, no-transform",
      Vary: "Cookie, Authorization",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
