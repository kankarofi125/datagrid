"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  RealtimeCtx,
  type RealtimeMessage,
} from "@/components/realtime/context";
import { resolveClientApiUrl } from "@/lib/api-client";

export type { RealtimeMessage };

type Envelope = {
  type: string;
  data?: unknown;
  payload?: Record<string, unknown>;
  at?: string;
};

type TicketResponse = {
  channel: string;
  ticket: string | null;
};

const MAX_WS_FAILURES_BEFORE_SSE = 3;
const INITIAL_RETRY_MS = 2000;
const MAX_RETRY_MS = 30000;

/**
 * Prefer dedicated WebSocket gateway (Fly/Railway) when
 * NEXT_PUBLIC_REALTIME_WS_URL is set, using short-lived tickets from
 * POST /api/realtime/ticket; falls back cleanly to SSE on Vercel.
 */
export function useRealtime(
  channel: string | null | undefined,
  onEvent?: (msg: RealtimeMessage) => void
) {
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeMessage | null>(null);
  const [seq, setSeq] = useState(0);
  const handler = useRef(onEvent);
  const wsBase = process.env.NEXT_PUBLIC_REALTIME_WS_URL;
  const transport: "ws" | "sse" | "none" = channel
    ? wsBase
      ? "ws"
      : "sse"
    : "none";

  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!channel || typeof window === "undefined") return;

    let cleaned = false;
    let ws: WebSocket | null = null;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let wsFailures = 0;
    let retryDelay = INITIAL_RETRY_MS;

    const emitEvent = (msg: RealtimeMessage) => {
      setLastEvent(msg);
      handler.current?.(msg);
    };

    const startSse = () => {
      if (cleaned || es) return;
      const rawUrl = `/api/realtime/stream?channel=${encodeURIComponent(channel)}`;
      const { url, crossOrigin } = resolveClientApiUrl(rawUrl);
      es = new EventSource(url, crossOrigin ? { withCredentials: true } : undefined);

      es.onopen = () => setConnected(true);
      es.onerror = () => setConnected(false);
      es.addEventListener("ready", () => setConnected(true));
      es.addEventListener("event", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as RealtimeMessage;
          emitEvent(data);
        } catch {
          /* ignore */
        }
      });
      es.addEventListener("seq", (e) => {
        try {
          const data = JSON.parse((e as MessageEvent).data) as { seq: number };
          setSeq(data.seq);
        } catch {
          /* ignore */
        }
      });
      es.addEventListener("ping", () => setConnected(true));
    };

    const connectWs = async () => {
      if (cleaned || !wsBase) return;

      let resolvedChannel = channel;
      let ticket: string | null = null;

      if (channel !== "public:grid") {
        try {
          const res = await fetch("/api/realtime/ticket", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ channel }),
          });
          if (cleaned) return;
          if (res.status === 503) {
            // Ticket signing not configured on server; use SSE directly
            startSse();
            return;
          }
          if (res.status === 401 || res.status === 403 || res.status === 404) {
            setConnected(false);
            return;
          }
          if (!res.ok) {
            throw new Error(`ticket_${res.status}`);
          }
          const data = (await res.json()) as TicketResponse;
          resolvedChannel = data.channel;
          ticket = data.ticket;
        } catch {
          if (cleaned) return;
          wsFailures++;
          if (wsFailures >= MAX_WS_FAILURES_BEFORE_SSE) {
            startSse();
            return;
          }
          const delay = retryDelay;
          retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
          retryTimer = setTimeout(() => void connectWs(), delay);
          return;
        }
      }

      if (cleaned) return;

      const base = wsBase.replace(/\/$/, "");
      const wsUrl =
        resolvedChannel === "public:grid"
          ? `${base}/?channel=public%3Agrid`
          : `${base}/?auth=1`;

      try {
        ws = new WebSocket(wsUrl);
      } catch {
        startSse();
        return;
      }

      let gotReady = false;

      ws.onopen = () => {
        if (cleaned || !ws) return;
        if (resolvedChannel !== "public:grid") {
          ws.send(
            JSON.stringify({
              type: "auth",
              channel: resolvedChannel,
              ticket,
            })
          );
        }
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 20000);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Envelope;
          if (msg.type === "ready") {
            gotReady = true;
            wsFailures = 0;
            retryDelay = INITIAL_RETRY_MS;
            setConnected(true);
            return;
          }
          if (msg.type === "pong" || msg.type === "ping") {
            if (gotReady) setConnected(true);
            return;
          }
          if (msg.type === "event" && msg.data && typeof msg.data === "object") {
            const data = msg.data as RealtimeMessage;
            if (data.type) emitEvent(data);
            return;
          }
          if (msg.at && msg.type) {
            emitEvent({
              type: msg.type,
              payload: msg.payload,
              at: msg.at,
            });
          }
        } catch {
          /* ignore */
        }
      };

      ws.onerror = () => setConnected(false);

      ws.onclose = (ev) => {
        setConnected(false);
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = undefined;
        }
        if (cleaned) return;

        if (!gotReady) {
          wsFailures++;
        }

        if (ev.code === 4401 || wsFailures >= MAX_WS_FAILURES_BEFORE_SSE) {
          startSse();
          return;
        }

        const delay = retryDelay;
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
        retryTimer = setTimeout(() => void connectWs(), delay);
      };
    };

    if (wsBase) {
      void connectWs();
    } else {
      startSse();
    }

    return () => {
      cleaned = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      ws?.close();
      es?.close();
      setConnected(false);
    };
  }, [channel, wsBase]);

  return { connected, lastEvent, seq, transport };
}

/**
 * Refetch when matching realtime events arrive.
 * Reuses the ancestor RealtimeProvider connection whenever the channel matches,
 * preventing duplicate SSE/WebSocket streams per tab.
 */
export function useRealtimeRefresh(
  channel: string | null | undefined,
  refresh: () => void,
  types?: string[]
) {
  const ctx = useContext(RealtimeCtx);
  const shared = Boolean(ctx && channel && ctx.channel === channel);
  const refreshRef = useRef(refresh);
  const typesRef = useRef(types);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    typesRef.current = types;
  }, [types]);

  const onEvent = useCallback((msg: RealtimeMessage) => {
    const filter = typesRef.current;
    if (!filter || filter.includes(msg.type) || msg.type === "invalidate") {
      refreshRef.current();
    }
  }, []);

  useEffect(() => {
    if (!shared || !ctx) return;
    return ctx.subscribe(onEvent);
  }, [shared, ctx, onEvent]);

  const standalone = useRealtime(shared ? null : channel, onEvent);

  if (shared && ctx) {
    return {
      connected: ctx.connected,
      lastEvent: ctx.lastEvent,
      seq: ctx.seq,
      transport: process.env.NEXT_PUBLIC_REALTIME_WS_URL
        ? ("ws" as const)
        : ("sse" as const),
    };
  }

  return standalone;
}
