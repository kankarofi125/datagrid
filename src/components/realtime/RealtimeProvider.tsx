"use client";

import { useCallback, useContext, useEffect, useMemo, useRef } from "react";
import {
  RealtimeCtx,
  type RealtimeMessage,
} from "@/components/realtime/context";
import { useRealtime } from "@/hooks/useRealtime";

export function RealtimeProvider({
  channel,
  children,
  onEvent,
}: {
  channel?: string | null;
  children: React.ReactNode;
  onEvent?: (msg: RealtimeMessage) => void;
}) {
  const listenersRef = useRef(new Set<(msg: RealtimeMessage) => void>());
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const dispatch = useCallback((msg: RealtimeMessage) => {
    onEventRef.current?.(msg);
    for (const listener of listenersRef.current) {
      try {
        listener(msg);
      } catch {
        /* isolate subscriber errors */
      }
    }
  }, []);

  const subscribe = useCallback((listener: (msg: RealtimeMessage) => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const { connected, lastEvent, seq } = useRealtime(channel, dispatch);

  const value = useMemo(
    () => ({
      connected,
      lastEvent,
      seq,
      channel: channel || null,
      subscribe,
    }),
    [connected, lastEvent, seq, channel, subscribe]
  );

  return <RealtimeCtx.Provider value={value}>{children}</RealtimeCtx.Provider>;
}

export function useRealtimeStatus() {
  const ctx = useContext(RealtimeCtx);
  return (
    ctx ?? {
      connected: false,
      lastEvent: null,
      seq: 0,
      channel: null,
      subscribe: () => () => {},
    }
  );
}

/** Live indicator for top bars */
export function RealtimeDot({ className }: { className?: string }) {
  const { connected } = useRealtimeStatus();
  return (
    <span
      className={className}
      title={connected ? "Realtime connected" : "Realtime offline"}
      aria-label={connected ? "Live" : "Offline"}
    >
      <span
        className={
          connected
            ? "inline-block h-1.5 w-1.5 rounded-full bg-success shadow-[0_0_6px_var(--success)]"
            : "inline-block h-1.5 w-1.5 rounded-full bg-ink/25"
        }
      />
    </span>
  );
}
