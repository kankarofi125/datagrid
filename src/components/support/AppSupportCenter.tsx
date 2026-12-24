"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import {
  FIELD_CONTROL_CLASS,
  FIELD_LABEL_CLASS,
  FieldLabel,
  FieldMessage,
} from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SkeletonPage } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";
import { step } from "@/components/layout/motion";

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

/** Display only; the TOPICS value is what gets sent. */
const TOPIC_LABELS: Record<(typeof TOPICS)[number], string> = {
  "Wallet Funding": "Wallet funding",
  "Pending Order": "Pending order",
  "NIN / BVN Slip": "NIN / BVN slip",
  "Transfer Issue": "Transfer issue",
  "Account & PIN": "Account & PIN",
  Other: "Other",
};

const FAQ_ITEMS = [
  {
    q: "Wallet funding not reflecting yet?",
    a: "Transfers to your dedicated PalmPay virtual account credit automatically once settlement clears (a 1% bank gateway fee applies). Open Wallet to refresh, or send us the transfer reference in a ticket.",
  },
  {
    q: "Order stuck on Processing?",
    a: "Most orders complete within 15 seconds. If the network is slow to answer, we keep asking and the order changes to Delivered or Refunded by itself. After 24 hours without an answer, the money goes back to your wallet.",
  },
  {
    q: "Need to reprint a NIN or BVN slip?",
    a: "Every paid identity verification is saved securely inside Services, then Identity, then Saved retrievals. Reopen, print or download PDF/PNG anytime at no extra cost.",
  },
  {
    q: "Lost your electricity token or exam PIN?",
    a: "Open Activity & receipts and tap the order — every meter token and exam PIN stays permanently saved and copyable on your receipt.",
  },
];

const SERVICE_NAMES: Record<string, string> = {
  DATA: "Data",
  AIRTIME: "Airtime",
  ELECTRICITY: "Electricity",
  CABLE: "Cable TV",
  EXAM_PIN: "Exam PIN",
  IDENTITY: "Identity",
  WALLET_FUND: "Funding",
  WALLET_TRANSFER: "Transfer",
};

export function AppSupportCenter({ whatsappPhone }: { whatsappPhone: string | null }) {
  const [data, setData] = useState<SupportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(false);

  const [topic, setTopic] = useState<string>("Pending Order");
  const [selectedOrderRef, setSelectedOrderRef] = useState("");
  const [message, setMessage] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitOk, setSubmitOk] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [faqQuery, setFaqQuery] = useState("");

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
    return <SkeletonPage variant="panel" />;
  }

  const userName = data?.user.name || "DataGrid member";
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
  const caseCount = (data?.tickets.length || 0) + (data?.disputes.length || 0);

  const faqNeedle = faqQuery.trim().toLowerCase();
  const faqs = FAQ_ITEMS.filter(
    (item) => !faqNeedle || `${item.q} ${item.a}`.toLowerCase().includes(faqNeedle)
  );

  return (
    <div className="w-full max-w-full space-y-4 overflow-x-clip px-4 pb-8 pt-4 sm:px-6 lg:space-y-5 lg:px-8 lg:py-8 xl:px-10">
      <div className="rise flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-tight tracking-[-0.02em] text-ink lg:text-[28px]">
            How can we help?
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink/65">
            {whatsappPhone ? "Chat with us, send" : "Send"} a ticket or find a quick answer. We
            reply from 07:00 to 22:00 WAT.
          </p>
        </div>
        {openTicketCount > 0 && (
          <a
            href="#support-cases"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full bg-warning-soft px-3.5 text-[13px] font-medium text-warning sm:self-auto"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
            {openTicketCount} open case{openTicketCount > 1 ? "s" : ""}
          </a>
        )}
      </div>

      {loadErr && (
        <div
          role="alert"
          className="rise flex items-center gap-3 rounded-control bg-danger-soft py-1 pl-4 pr-2 text-[13px] text-danger"
        >
          <Icon name="alert" size={18} />
          <span className="min-w-0 flex-1">Couldn’t load your past tickets.</span>
          <button type="button" onClick={load} className="min-h-11 px-2 font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <div
        className={cn(
          "rise grid gap-4 [--i:1] lg:gap-5",
          whatsappPhone ? "sm:grid-cols-3" : "sm:grid-cols-2"
        )}
      >
        {whatsappPhone && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="forest-card pressable flex items-center gap-3 p-4 text-white lg:p-5"
          >
            <ContactBody
              icon="whatsapp"
              title="Chat on WhatsApp"
              caption="Talk to a person"
              inverse
            />
          </a>
        )}
        <a href="#support-form" className="surface surface-interactive flex items-center gap-3 p-4 lg:p-5">
          <ContactBody icon="mail" title="Send a ticket" caption="Tracked in this app" />
        </a>
        <Link href="/history" className="surface surface-interactive flex items-center gap-3 p-4 lg:p-5">
          <ContactBody icon="receipt" title="View receipts" caption="Tokens, PINs and status" />
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="min-w-0 space-y-4 lg:col-span-7 lg:space-y-5">
          <div className="min-w-0">
            <section
              className="surface rise min-w-0 p-5 [--i:2] lg:p-6"
              aria-labelledby="faq-title"
              data-reveal
            >
              <h2 id="faq-title" className="text-base font-semibold text-ink">
                Quick answers
              </h2>
              <div className="relative mt-3">
                <Icon
                  name="search"
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/60"
                />
                <input
                  type="search"
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                  placeholder="Search answers"
                  aria-label="Search answers"
                  className={cn(FIELD_CONTROL_CLASS, "h-12 w-full rounded-control pl-11 pr-3.5 text-base sm:text-sm")}
                />
              </div>
              {faqs.length === 0 ? (
                <p className="mt-4 text-sm text-ink/60">
                  No answer matches that. Send us a ticket below.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-line">
                  {faqs.map((item) => (
                    <details key={item.q} className="smooth-details group">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 text-sm font-medium text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 flex-1">{item.q}</span>
                        <Icon
                          name="chevron-down"
                          size={18}
                          className="text-ink/60 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <p className="pb-4 pr-8 text-[13px] leading-relaxed text-ink/72">
                        {item.a}
                      </p>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="min-w-0">
            <form
              id="support-form"
              onSubmit={submitTicket}
              className="surface rise min-w-0 scroll-mt-24 space-y-5 p-5 [--i:3] lg:p-6"
              data-reveal
            >
              <div>
                <h2 className="text-base font-semibold text-ink">Send a ticket</h2>
                <p className="mt-1 text-[13px] text-ink/60">
                  {whatsappPhone
                    ? "Your topic, order and message are also added to the WhatsApp chat."
                    : "Pick a topic, and the order if it is about one."}
                </p>
              </div>

              <div>
                <p className={cn(FIELD_LABEL_CLASS, "mb-2")}>Topic</p>
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTopic(item)}
                      aria-pressed={topic === item}
                      className="chip"
                    >
                      {TOPIC_LABELS[item]}
                    </button>
                  ))}
                </div>
              </div>

              {data && data.recentOrders.length > 0 && (
                <div className="min-w-0">
                  <p className={cn(FIELD_LABEL_CLASS, "mb-2")}>
                    Attach a recent order (optional)
                  </p>
                  <div className="no-scrollbar flex w-full max-w-full gap-2 overflow-x-auto p-px">
                    {data.recentOrders.slice(0, 8).map((ord) => {
                      const active = selectedOrderRef === ord.orderRef;
                      return (
                        <button
                          key={ord.orderRef}
                          type="button"
                          aria-pressed={active}
                          data-selected={active}
                          onClick={() =>
                            setSelectedOrderRef(active ? "" : ord.orderRef)
                          }
                          className="option-card pressable shrink-0 px-3.5 py-2.5 text-left"
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="text-[13px] font-semibold text-ink">
                              {SERVICE_NAMES[ord.service] || ord.service}
                            </span>
                            <span className="num text-[13px] font-semibold text-ink">
                              {formatNaira(ord.amount, { compact: true })}
                            </span>
                          </span>
                          <span className="num mt-0.5 block text-[11px] text-ink/60">
                            {ord.orderRef}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <FieldLabel htmlFor="support-order-ref" className="mb-1.5 block">
                  Order reference (optional)
                </FieldLabel>
                <input
                  id="support-order-ref"
                  type="text"
                  value={selectedOrderRef}
                  onChange={(e) => setSelectedOrderRef(e.target.value)}
                  placeholder="DG-…"
                  className={cn(FIELD_CONTROL_CLASS, "num h-12 w-full rounded-control px-3.5 text-base sm:text-sm")}
                />
              </div>

              <div>
                <FieldLabel htmlFor="support-message" className="mb-1.5 block">
                  What happened?
                </FieldLabel>
                <textarea
                  id="support-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us what went wrong and when"
                  className={cn(FIELD_CONTROL_CLASS, "w-full resize-none rounded-control px-3.5 py-3 text-base sm:text-sm")}
                />
              </div>

              {submitErr && <FieldMessage error={submitErr} />}
              {submitOk && (
                <p
                  role="status"
                  className="rise flex items-start gap-2 rounded-control bg-success-soft px-3.5 py-3 text-[13px] font-medium text-success [--i:0]"
                >
                  <Icon name="check-circle" size={18} />
                  {submitOk}
                </p>
              )}

              <Button type="submit" size="lg" fullWidth disabled={pending}>
                {pending ? "Submitting ticket…" : "Submit ticket"}
              </Button>
            </form>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <div className="min-w-0">
            <section id="support-cases" className="surface min-w-0 scroll-mt-24 overflow-hidden">
              <div className="rise flex items-center justify-between gap-2 px-5 py-4 [--i:3]" data-reveal>
                <h2 className="text-base font-semibold text-ink">
                  Your tickets and disputes
                </h2>
                <span className="num rounded-full bg-well px-2.5 py-0.5 text-xs font-semibold text-ink/72">
                  {caseCount}
                </span>
              </div>

              {!data || caseCount === 0 ? (
                <div className="rise flex flex-col items-center border-t border-line px-6 py-8 text-center [--i:4]" data-reveal>
                  <span className="icon-tile">
                    <Icon name="help" />
                  </span>
                  <p className="mt-3 text-sm font-medium text-ink">Nothing here yet</p>
                  <p className="mt-1 text-[13px] text-ink/60">
                    Tickets and order disputes show here with their status.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {data.tickets.map((t, index) => (
                    <li key={`t-${t.id}`} className="rise px-5 py-4" style={step(4 + index)} data-reveal>
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">
                          {t.subject}
                        </p>
                        <StatusBadge status={t.status} size="xs" />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink/72">
                        {t.body}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink/60">
                        <span className="num">{formatNigeriaDateTime(t.createdAt)}</span>
                        {t.orderRef && <OrderLink orderRef={t.orderRef} />}
                      </div>
                    </li>
                  ))}

                  {data.disputes.map((d, index) => (
                    <li
                      key={`d-${d.id}`}
                      className="rise px-5 py-4"
                      style={step(4 + data.tickets.length + index)}
                      data-reveal
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink">
                          Dispute · {SERVICE_NAMES[d.service] || d.service}{" "}
                          <span className="num">
                            ({formatNaira(d.amount, { compact: true })})
                          </span>
                        </p>
                        <StatusBadge status={d.status} size="xs" />
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed text-ink/72">
                        {d.reason}
                      </p>
                      {d.resolution && (
                        <p className="mt-2 rounded-control bg-success-soft px-3 py-2 text-xs text-success">
                          Resolution: {d.resolution}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink/60">
                        <span className="num">{formatNigeriaDateTime(d.createdAt)}</span>
                        <OrderLink orderRef={d.orderRef} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

function ContactBody({
  icon,
  title,
  caption,
  inverse = false,
}: {
  icon: IconName;
  title: string;
  caption: string;
  inverse?: boolean;
}) {
  return (
    <>
      <span className={inverse ? "grid h-10 w-10 shrink-0 place-items-center rounded-control bg-white/10 text-white" : "icon-tile-brand"}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className={cn("block text-xs", inverse ? "text-moss-light" : "text-ink/60")}>
          {caption}
        </span>
      </span>
      <Icon name="arrow-right" size={16} />
    </>
  );
}

function OrderLink({ orderRef }: { orderRef: string }) {
  return (
    <Link
      href={`/history/${encodeURIComponent(orderRef)}`}
      className="num inline-flex min-h-11 items-center gap-1 truncate font-semibold text-brand hover:text-brand-hover"
    >
      {orderRef}
      <Icon name="arrow-right" size={14} />
    </Link>
  );
}
