"use client";

import { useRouter } from "next/navigation";
import { useWaitingOrders } from "@/hooks/useWaitingOrders";
import { isWaiting } from "@/lib/receipt-text";

/** Loads the page it is on again once an order that was waiting has ended. Shows nothing. */
export function RefreshWhenEnded({ orders }: { orders: { orderRef: string; status: string }[] }) {
  const router = useRouter();
  const waiting = orders.filter((order) => isWaiting(order.status)).map((order) => order.orderRef);
  useWaitingOrders(waiting, () => router.refresh());
  return null;
}
