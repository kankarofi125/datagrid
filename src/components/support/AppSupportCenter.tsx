"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { MotionMobileHeader, MotionPageHeader } from "@/components/motion/PageChrome";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { Reveal } from "@/components/motion/Reveal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";

type TicketRow = {
  id: string;
  orderRef: string | null;
  subject: string;
  body: string;
  status: string;
  createdAt: string;
};

type DisputeRow = {
  id: string;
  reason: string;
  status: string;
  resolution: string | null;
  createdAt: string;
  orderRef: string;
  service: string;
  amount: number;
  txStatus: string;
};

type RecentOrder = {
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  target: string;
  createdAt: string;
};

type SupportPayload = {
  user: { name: string; phone: string; email: string };
  tickets: TicketRow[];
  disputes: DisputeRow[];
  recentOrders: RecentOrder[];
};

const TOPICS = [
  "Wallet Funding",
  "Pending Order",
  "NIN / BVN Slip",
  "Transfer Issue",
  "Account & PIN",
  "Other",
] as const;

const FAQ_ITEMS = [
  {
    q: "Wallet funding not reflecting yet?",
    a: "Transfers to your dedicated PalmPay virtual account credit automatically once settlement clears (a 1% bank gateway fee applies). Open Wallet to refresh, or attach the transfer reference below.",
  },
  {
    q: "Order stuck on Processing?",
    a: "Most orders complete within 15 seconds. If an upstream provider fails, your DataGrid wallet is refunded automatically — check Activity & Receipts for the exact audit trail.",
  },
  {
    q: "Need to reprint a NIN or BVN slip?",
    a: "Every paid identity verification is saved securely inside Services → Identity → Saved Retrievals. Reopen and print or download PDF/PNG anytime at no extra cost.",
  },
  {
    q: "Lost your electricity token or exam PIN?",
    a: "Open Activity & Receipts and tap the order — every meter token and exam PIN stays permanently saved and copyable on your receipt.",
  },
];

const SERVICE_NAMES: Record<string, string> = {
  DATA: "Data",
  AIRTIME: "Airtime",
  ELECTRICITY: "Power",
  CABLE: "Cable TV",
  EXAM_PIN: "Exam PIN",
  IDENTITY: "Identity",
  WALLET_FUND: "Funding",
  WALLET_TRANSFER: "Transfer",
};

export function AppSupportCenter({ whatsappPhone }: { whatsappPhone: string }) {
  const [data, setData] = useState<SupportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(false);

  const [topic, setTopic] = useState<string>("Pending Order");
  const [selectedOrderRef, setSelectedOrderRef] = useState("");
  const [message, setMessage] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitOk, setSubmitOk] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const load = useCallback(() => {
    fetch("/api/support/tickets", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.json();
      })
      .then((payload) => {
        setLoadErr(false);
        setData({
          user: payload.user || { name: "", phone: "", email: "" },
          tickets: payload.tickets || [],
          disputes: payload.disputes || [],
          recentOrders: payload.recentOrders || [],
        });
      })
      .catch(() => setLoadErr(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setSubmitErr(null);
    setSubmitOk(null);

    const cleanBody = message.trim();
    if (cleanBody.length < 8) {
      setSubmitErr("Please describe the issue in at least a few words.");
      return;
    }

    start(async () => {
      try {
        const res = await fetch("/api/support/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: topic,
            orderRef: selectedOrderRef.trim() || undefined,
            body: cleanBody,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok || !json.ticket) {
          setSubmitErr(json.error || "Could not submit your ticket.");
          return;
        }
        setData((prev) =>
          prev
            ? { ...prev, tickets: [json.ticket as TicketRow, ...prev.tickets] }
            : prev
        );
        setMessage("");
        setSubmitOk("Support ticket created. Our team will respond shortly.");
      } catch {
        setSubmitErr("Network error — please try again.");
      }
    });
  }

  if (loading) {
    return <SkeletonPage variant="form" />;
  }

  const userName = data?.user.name || "DataGrid Member";
  const userPhone = data?.user.phone || "";
  const cleanRef = selectedOrderRef.trim();
  const waParts = [
    `Hi DataGrid Support, this is ${userName}${userPhone ? ` (${userPhone})` : ""}.`,
    `Topic: ${topic}.`,
    cleanRef ? `Order Ref: ${cleanRef}.` : "",
    message.trim() ? `Details: ${message.trim()}` : "I need assistance with my account.",
  ].filter(Boolean);
  const waHref = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    waParts.join(" ")
  )}`;

  const openTicketCount =
    (data?.tickets.filter((t) => t.status === "OPEN").length || 0) +
    (data?.disputes.filter((d) => d.status === "OPEN" || d.status === "INVESTIGATING")
      .length || 0);

  return (
    <div className="w-full max-w-full space-y-4 overflow-x-clip px-4 pb-8 pt-3 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      <MobileOnly>
        <MotionMobileHeader
          kicker="In-App Support Desk"
          title="Help & Support"
          trailing={
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-green/10 px-2.5 py-1 font-mono-num text-[10px] font-semibold text-green">
              <span className="h-1.5 w-1.5 rounded-full bg-green" />
              07:00–22:00 WAT
            </span>
          }
        />
      </MobileOnly>

      <DesktopOnly>
        <MotionPageHeader
          kicker="Signed-In Support Desk · WAT"
          title="Help & Support"
          description="Attach any recent order in one tap, log a support ticket, or chat directly with our live WhatsApp desk."
          actions={
            <span className="inline-flex h-9 items-center gap-2 rounded-full border border-green/20 bg-green/[0.08] px-3.5 font-mono-num text-[10.5px] font-semibold text-green">
              <span className="h-1.5 w-1.5 rounded-full bg-green" />
              {openTicketCount > 0
                ? `${openTicketCount} Active Case${openTicketCount > 1 ? "s" : ""}`
                : "Desk Online · WAT"}
            </span>
          }
        />
      </DesktopOnly>

      {loadErr && (
        <div className="rounded-2xl border border-danger/25 bg-danger/[0.06] px-4 py-3 text-xs text-danger">
          Couldn’t load your past tickets.{" "}
          <button type="button" onClick={load} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Left Column: Live Desk + Ticket Composer */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {/* Radiant Forest-Emerald Live WhatsApp Desk Card */}
          <Reveal delay={30} className="min-w-0">
            <section className="wallet-card relative min-w-0 max-w-full overflow-hidden rounded-[24px] p-4 text-white sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#25D366]/35 bg-[#25D366]/15 px-3 py-1 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#86efac]">
                  <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#25D366]" />
                  Live Human Desk
                </span>
                <span className="font-mono-num min-w-0 truncate text-[10px] text-white/60">
                  Signed in as {userPhone || userName}
                </span>
              </div>

              <h2 className="mt-3.5 text-[17px] font-bold leading-snug tracking-[-0.02em] text-white sm:text-xl">
                Need fast resolution on an order?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-white/72 sm:text-sm">
                Tap any recent order below to attach its reference automatically,
                then open WhatsApp or submit a tracked support ticket.
              </p>

              {/* Quick Recent Order Chips */}
              {data && data.recentOrders.length > 0 && (
                <div className="mt-4 min-w-0 max-w-full">
                  <p className="font-mono-num mb-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#f2b84b]">
                    Attach a recent order (optional)
                  </p>
                  <div className="no-scrollbar flex w-full max-w-full gap-2 overflow-x-auto pb-1">
                    {data.recentOrders.slice(0, 8).map((ord) => {
                      const active = selectedOrderRef === ord.orderRef;
                      return (
                        <button
                          key={ord.orderRef}
                          type="button"
                          onClick={() =>
                            setSelectedOrderRef(active ? "" : ord.orderRef)
                          }
                          className={cn(
                            "pressable shrink-0 rounded-2xl border px-3 py-2 text-left transition",
                            active
                              ? "border-[#86efac] bg-white text-[#06281c] shadow-sm"
                              : "border-white/14 bg-white/[0.08] text-white hover:bg-white/[0.14]"
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[11.5px] font-bold">
                              {SERVICE_NAMES[ord.service] || ord.service}
                            </span>
                            <span
                              className={cn(
                                "font-mono-num text-[11px] font-semibold",
                                active ? "text-green" : "text-[#86efac]"
                              )}
                            >
                              {formatNaira(ord.amount, { compact: true })}
                            </span>
                          </div>
                          <p
                            className={cn(
                              "font-mono-num mt-0.5 text-[9.5px]",
                              active ? "text-ink/58" : "text-white/58"
                            )}
                          >
                            {ord.orderRef}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:gap-2.5">
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pressable inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#22c55e] px-5 text-xs font-bold text-[#032312] shadow-[0_12px_24px_-12px_rgba(34,197,94,0.8)] transition hover:bg-[#16a34a] hover:text-white"
                >
                  <span>Chat on WhatsApp</span>
                  <span aria-hidden>↗</span>
                </a>
                <Link
                  href="/history"
                  className="pressable inline-flex h-11 items-center justify-center rounded-full border border-white/18 bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/18"
                >
                  View Receipts
                </Link>
              </div>
            </section>
          </Reveal>

          {/* In-App Support Ticket Composer */}
          <Reveal delay={70} className="min-w-0">
            <form
              onSubmit={submitTicket}
              className="min-w-0 space-y-4 rounded-[24px] border border-ink/[0.08] bg-white p-4 shadow-[0_14px_34px_-22px_rgba(6,28,20,0.2)] sm:p-6"
            >
              <div>
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                  In-App Ticket
                </p>
                <h2 className="mt-1 text-base font-bold tracking-[-0.02em] text-ink">
                  Log a support request
                </h2>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-ink/60">Topic</p>
                <div className="flex flex-wrap gap-1.5">
                  {TOPICS.map((item) => {
                    const active = topic === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setTopic(item)}
                        className={cn(
                          "pressable rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-[#083826] bg-[#083826] text-white"
                            : "border-ink/[0.1] bg-[#f7f6f2] text-ink/72 hover:border-green/35 hover:bg-white"
                        )}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="support-order-ref"
                  className="mb-1.5 block text-xs font-medium text-ink/60"
                >
                  Order reference (optional)
                </label>
                <input
                  id="support-order-ref"
                  type="text"
                  value={selectedOrderRef}
                  onChange={(e) => setSelectedOrderRef(e.target.value)}
                  placeholder="DG-2026…"
                  className="font-mono-num h-11 w-full rounded-[14px] border border-ink/[0.12] bg-[#faf9f6] px-3.5 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-green focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="support-message"
                  className="mb-1.5 block text-xs font-medium text-ink/60"
                >
                  How can we help?
                </label>
                <textarea
                  id="support-message"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what happened so our team can resolve it fast…"
                  className="w-full resize-none rounded-[14px] border border-ink/[0.12] bg-[#faf9f6] px-3.5 py-3 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-green focus:bg-white"
                />
              </div>

              {submitErr && (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/25 bg-danger/[0.06] px-3 py-2 text-xs font-medium text-danger"
                >
                  {submitErr}
                </p>
              )}
              {submitOk && (
                <p
                  role="status"
                  className="rounded-xl border border-green/25 bg-green/[0.08] px-3 py-2 text-xs font-semibold text-green"
                >
                  {submitOk}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="pressable inline-flex h-11 w-full items-center justify-center rounded-full bg-gradient-to-r from-[#083826] via-[#0d4a33] to-[#083826] px-5 text-[13.5px] font-bold text-white shadow-[0_12px_24px_-14px_rgba(7,45,32,0.85)] transition hover:brightness-110 disabled:opacity-55"
              >
                {pending ? "Submitting ticket…" : "Submit Support Ticket"}
              </button>
            </form>
          </Reveal>
        </div>

        {/* Right Column: Active Tickets & Disputes + Instant Answers */}
        <div className="min-w-0 space-y-4 lg:col-span-5">
          {/* User's Tickets & Order Disputes */}
          <Reveal delay={90} className="min-w-0">
            <section className="min-w-0 rounded-[24px] border border-ink/[0.08] bg-white p-4 shadow-[0_14px_34px_-22px_rgba(6,28,20,0.2)] sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                    Your Cases
                  </p>
                  <h2 className="mt-0.5 text-base font-bold tracking-[-0.02em] text-ink">
                    Tickets &amp; Disputes
                  </h2>
                </div>
                <span className="font-mono-num rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-ink/65">
                  {(data?.tickets.length || 0) + (data?.disputes.length || 0)}
                </span>
              </div>

              {(!data ||
                (data.tickets.length === 0 && data.disputes.length === 0)) ? (
                <p className="mt-3.5 rounded-2xl border border-dashed border-ink/[0.11] bg-[#faf9f6] px-4 py-4 text-xs leading-relaxed text-ink/55">
                  No support tickets or order disputes yet. Any request you log
                  appears here with live status updates.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {data.tickets.map((t) => (
                    <article
                      key={`t-${t.id}`}
                      className="rounded-2xl border border-ink/[0.08] bg-[#fcfbf8] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-ink">
                          {t.subject}
                        </p>
                        <StatusBadge status={t.status} size="xs" />
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink/65">
                        {t.body}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-ink/48">
                        <span className="font-mono-num">
                          {formatNigeriaDateTime(t.createdAt)}
                        </span>
                        {t.orderRef && (
                          <Link
                            href={`/history/${encodeURIComponent(t.orderRef)}`}
                            className="font-mono-num truncate font-semibold text-green hover:underline"
                          >
                            {t.orderRef} →
                          </Link>
                        )}
                      </div>
                    </article>
                  ))}

                  {data.disputes.map((d) => (
                    <article
                      key={`d-${d.id}`}
                      className="rounded-2xl border border-amber-500/20 bg-amber-50/40 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-ink">
                          Dispute · {SERVICE_NAMES[d.service] || d.service} (
                          {formatNaira(d.amount, { compact: true })})
                        </p>
                        <StatusBadge status={d.status} size="xs" />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink/70">
                        {d.reason}
                      </p>
                      {d.resolution && (
                        <p className="mt-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-green">
                          Resolution: {d.resolution}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-ink/50">
                        <span className="font-mono-num">
                          {formatNigeriaDateTime(d.createdAt)}
                        </span>
                        <Link
                          href={`/history/${encodeURIComponent(d.orderRef)}`}
                          className="font-mono-num font-semibold text-green hover:underline"
                        >
                          {d.orderRef} →
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </Reveal>

          {/* Updated Quick Answers */}
          <Reveal delay={120} className="min-w-0">
            <section className="min-w-0 rounded-[24px] border border-ink/[0.08] bg-white p-4 shadow-[0_14px_34px_-22px_rgba(6,28,20,0.2)] sm:p-6">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-green">
                Instant Answers
              </p>
              <dl className="mt-3 divide-y divide-ink/[0.07]">
                {FAQ_ITEMS.map((item) => (
                  <div key={item.q} className="py-3 first:pt-0 last:pb-0">
                    <dt className="text-xs font-bold text-ink sm:text-[13px]">
                      {item.q}
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-ink/62">
                      {item.a}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
