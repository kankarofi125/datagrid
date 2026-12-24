"use client";

import { useEffect, useRef } from "react";
import { useRealtimeStatus } from "@/components/realtime/RealtimeProvider";
import { isWaiting } from "@/lib/receipt-text";

/** What /api/orders/[orderRef] says about an order. */
export type OrderNow = {
  order: {
    orderRef: string;
    status: string;
    amount: number;
    token: string | null;
    deliveredAt: string | null;
  };
  balance: number;
};

const FIRST_PAUSE = 3_000;
const LONGEST_PAUSE = 60_000;

/**
 * Calls `onEnded` when one of these waiting orders has its outcome. The live channel brings
 * that news at once. In case it is down, the first order is also asked about now and then,
 * less and less often, and not at all while the page is in the background.
 */
export function useWaitingOrders(refs: string[], onEnded: (now: OrderNow) => void) {
  const { subscribe } = useRealtimeStatus();
  const handler = useRef(onEnded);
  useEffect(() => {
    handler.current = onEnded;
  }, [onEnded]);

  const list = refs.join(",");
  useEffect(() => {
    if (!list) return;
    const waiting = list.split(",");
    let pause = FIRST_PAUSE;
    let timer: number | undefined;
    let stopped = false;

    const ask = async (orderRef: string) => {
      try {
        const reply = await fetch(`/api/orders/${encodeURIComponent(orderRef)}`, { cache: "no-store" });
        const now: OrderNow | null = reply.ok ? await reply.json() : null;
        if (now && !stopped && !isWaiting(now.order.status)) handler.current(now);
      } catch {
        /* offline: the next try may work */
      }
    };
    const askLater = () => {
      timer = window.setTimeout(async () => {
        if (!document.hidden) await ask(waiting[0]);
        if (!stopped) askLater();
      }, pause);
      pause = Math.min(pause * 1.4, LONGEST_PAUSE);
    };
    const onReturn = () => {
      if (!document.hidden) void ask(waiting[0]);
    };

    askLater();
    document.addEventListener("visibilitychange", onReturn);
    const unsubscribe = subscribe(({ type, payload }) => {
      const orderRef = String(payload?.orderRef);
      if (/^tx:(?:delivered|refunded)$/.test(type) && waiting.includes(orderRef)) void ask(orderRef);
    });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      unsubscribe();
    };
  }, [list, subscribe]);
}
