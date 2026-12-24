"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useBlockingLoader } from "@/components/ui/BlockingLoader";
import { useWaitingOrders } from "@/hooks/useWaitingOrders";
import { formatPrice } from "@/lib/money";
import { readPinProblem, type PinProblem, type PinReply } from "@/lib/pin-feedback";
import { isWaiting } from "@/lib/receipt-text";

type TrailStep = { at: string; status: string; note?: string };

/** The order as the server saved it. Receipts use this amount, not one worked out here. */
export type PaidOrder = {
  orderRef: string;
  amount: number;
  status?: string;
  token?: string | null;
  deliveredAt?: string | null;
  statusTrail?: TrailStep[];
  meta?: unknown;
};

export type PurchaseReply = PinReply & {
  /** With PRICE_CHANGED: what the order costs now. */
  amount?: number;
  balance?: number;
  transaction?: PaidOrder;
};

/** `unconfirmed`: no clear answer came back, so the order may or may not have gone through. */
export type PurchaseStatus = "idle" | "processing" | "delivered" | "failed" | "unconfirmed";

/** Refusals that ended an order. After any other one, the same order can still be tried again. */
const ORDER_ENDED = ["INSUFFICIENT", "PROVIDER_FAILED", "IDEMPOTENCY_FAILED"];

function newOrderKey(): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `web_${Date.now()}_${random}`;
}

/**
 * One checkout: the wallet balance, the PIN sheet and the payment itself.
 *
 * The customer pays the amount they were shown. If it went up in the meantime, the server
 * refuses and the sheet asks again with the new price. Every try of an order carries the
 * same key until that order ends, so trying again after a dropped connection cannot pay twice.
 */
export function usePurchase<Reply extends PurchaseReply = PurchaseReply>({
  endpoint,
  onPaid,
  onPricesMoved,
  failureText,
}: {
  endpoint: string;
  onPaid?: (reply: Reply) => void;
  /** A price or an on/off switch is not what this page shows: load the prices again. */
  onPricesMoved: () => void;
  /** Rewords an error reply, where the server's own words may not suit a customer. */
  failureText?: (reply: Reply) => string | undefined;
}) {
  const router = useRouter();
  const { runBlocking } = useBlockingLoader();
  const [pending, start] = useTransition();
  const [balance, setBalance] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [request, setRequest] = useState<{ amount: number; body: object } | null>(null);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<PurchaseStatus>("idle");
  const [trail, setTrail] = useState<TrailStep[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const [canRetry, setCanRetry] = useState(true);
  const [order, setOrder] = useState<PaidOrder | null>(null);
  const attempt = useRef({ key: "", order: "", unanswered: false });

  const loadBalance = useCallback(
    () =>
      fetch("/api/wallet")
        .then((res) => res.json())
        .then((wallet) => {
          if (wallet.balance != null) setBalance(Number(wallet.balance));
        })
        .catch(() => {})
        .finally(() => setReady(true)),
    []
  );

  useEffect(() => {
    void loadBalance();
  }, [loadBalance]);

  // The network can answer after the receipt is already on the screen.
  useWaitingOrders(order && isWaiting(order.status) ? [order.orderRef] : [], (now) => {
    setOrder((paid) => (paid?.orderRef === now.order.orderRef ? { ...paid, ...now.order } : paid));
    setBalance(now.balance);
    router.refresh();
  });

  const amount = request?.amount ?? 0;

  /** Opens the PIN sheet for an order of `total` naira. */
  function begin(total: number, body: object) {
    setError(null);
    setPinProblem(null);
    if (balance !== null && balance < total) {
      setError("Insufficient balance. Add money to your wallet first.");
      return;
    }
    // Closing the sheet without an answer and starting again is still the same order.
    const order = JSON.stringify(body);
    const { unanswered, order: earlier } = attempt.current;
    if (!unanswered || earlier !== order) {
      attempt.current = { key: newOrderKey(), order, unanswered: false };
    }
    setRequest({ amount: total, body });
    setOrder(null);
    setNotice(null);
    setPin("");
    setTrail([]);
    setStatus("idle");
    setOpen(true);
  }

  function pay(code: string) {
    if (!request || code.length < 4) return;
    setPin(code);
    start(() =>
      runBlocking(async () => {
        setStatus("processing");
        setError(null);
        setPinProblem(null);
        let reply: Reply;
        let ok: boolean;
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...request.body,
              expectedAmount: request.amount,
              pin: code,
              idempotencyKey: attempt.current.key,
            }),
          });
          reply = await res.json();
          ok = res.ok;
        } catch {
          attempt.current.unanswered = true;
          setStatus("unconfirmed");
          return;
        }
        if (reply.code === "RUNNING") {
          setStatus("unconfirmed");
          return;
        }
        if (ok || ORDER_ENDED.includes(reply.code ?? "")) {
          attempt.current = { ...attempt.current, key: newOrderKey(), unanswered: false };
        }
        if (reply.balance != null) setBalance(reply.balance);
        else if (ok) void loadBalance();

        if (ok && reply.transaction) {
          setOrder(reply.transaction);
          setTrail(reply.transaction.statusTrail ?? []);
          setStatus("delivered");
          onPaid?.(reply);
          router.refresh();
          return;
        }
        if (reply.code === "PRICE_CHANGED" && reply.amount) {
          setNotice(
            `The price went up from ${formatPrice(request.amount)} to ${formatPrice(reply.amount)}. Enter your PIN to pay the new price, or close this to stop.`
          );
          setRequest({ ...request, amount: reply.amount });
          setPin("");
          setStatus("idle");
          onPricesMoved();
          return;
        }
        const message = failureText?.(reply) || reply.error || "This order could not be completed.";
        const offSale = reply.code === "OFF_SALE";
        if (offSale) onPricesMoved();
        setCanRetry(!offSale);
        setPinProblem(readPinProblem(reply));
        setError(offSale ? `${message} You were not charged.` : message);
        setTrail(reply.transaction?.statusTrail ?? []);
        setStatus("failed");
      })
    );
  }

  return {
    /** False until the wallet balance has been asked for. */
    ready,
    balance,
    /** For the page, while the sheet is closed. */
    error: open ? null : error,
    setError,
    begin,
    /** What the open sheet asks for. Goes up with the price. */
    amount,
    /** Set once paid. */
    order,
    /** Everything `ConfirmPurchaseSheet` needs except what is being bought. */
    sheet: {
      open,
      onClose: () => {
        setOpen(false);
        setError(null);
        setPinProblem(null);
      },
      amount,
      balanceAfter: balance !== null ? Math.max(0, balance - amount) : null,
      pin,
      onPinChange: setPin,
      onPinDeniedReset: () => {
        setError(null);
        setPinProblem(null);
        setPin("");
        setTrail([]);
        setStatus("idle");
      },
      status,
      trail,
      error,
      pinProblem,
      canRetry,
      notice,
      pending,
      onConfirm: pay,
    },
  };
}
