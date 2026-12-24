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
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { PageShell } from "@/components/motion/PageChrome";
import { HelpSkeleton } from "@/components/support/HelpSkeleton";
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
    return <HelpSkeleton />;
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
    <PageShell>
      <div className="bento lg:grid-cols-12 lg:items-start">
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-gutter">
          <section className="forest-card rise order-1 min-w-0 p-5 lg:p-7" aria-labelledby="help-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 id="help-title" className="display text-[clamp(1.9rem,8vw,2.75rem)] text-ink">
                How can we help?
              </h1>
              {openTicketCount > 0 && (
                <a
                  href="#support-cases"
                  className="num inline-flex min-h-11 shrink-0 items-center rounded-control bg-warning-soft px-3.5 text-[13px] font-bold text-warning"
                >
                  {openTicketCount} open case{openTicketCount > 1 ? "s" : ""}
                </a>
              )}
            </div>
            <div className="relative mt-5">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/72"
              />
              <input
                type="search"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Search answers"
                aria-label="Search answers"
                className={cn(FIELD_CONTROL_CLASS, "h-13 w-full rounded-control pl-11 pr-3.5 text-base")}
              />
            </div>
            {faqs.length === 0 ? (
              <p className="mt-4 text-sm text-ink/72">No answer matches that. Send us a ticket below.</p>
            ) : (
              <div className="mt-2 divide-y divide-line">
                {faqs.map((item) => (
                  <details key={item.q} className="smooth-details group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 text-[15px] font-bold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">{item.q}</span>
                      <Icon
                        name="chevron-down"
                        size={18}
                        className="text-ink/72 transition-transform group-open:rotate-180"
                      />
                    </summary>
                    <p className="pb-4 pr-8 text-sm leading-relaxed text-ink/80">{item.a}</p>
                  </details>
                ))}
              </div>
            )}
          </section>

          <form
            id="support-form"
            onSubmit={submitTicket}
            className="surface rise order-3 min-w-0 scroll-mt-24 space-y-5 p-5 lg:p-7"
            style={step(2)}
          >
            <div>
              <h2 className="display text-[26px] text-ink">Send a ticket</h2>
              {whatsappPhone && (
                <p className="mt-1.5 text-[13px] text-ink/65">
                  Your topic, order and message are also added to the WhatsApp chat.
                </p>
              )}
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
                <p className={cn(FIELD_LABEL_CLASS, "mb-2")}>Attach a recent order (optional)</p>
                <div className="no-scrollbar flex w-full max-w-full gap-2 overflow-x-auto p-px">
                  {data.recentOrders.slice(0, 8).map((ord) => {
                    const active = selectedOrderRef === ord.orderRef;
                    return (
                      <button
                        key={ord.orderRef}
                        type="button"
                        aria-pressed={active}
                        data-selected={active}
                        onClick={() => setSelectedOrderRef(active ? "" : ord.orderRef)}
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
                        <span className="num mt-0.5 block text-[11px] text-ink/65">{ord.orderRef}</span>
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

        <div className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-gutter">
          <div className="bento order-2 grid-cols-2">
            {whatsappPhone && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="moss-panel surface-interactive rise col-span-2 flex min-h-24 items-center gap-4 p-5 text-ink"
              >
                <Icon name="whatsapp" size={30} />
                <span className="min-w-0 flex-1">
                  <span className="display block text-[22px]">Chat on WhatsApp</span>
                  <span className="mt-1 block text-[13px] text-ink/72">
                    Talk to a person, 07:00 to 22:00 WAT
                  </span>
                </span>
                <Icon name="arrow-right" size={18} />
              </a>
            )}
            <ContactTile href="#support-form" glyph="help" title="Send a ticket" />
            <ContactTile href="/history" glyph="activity" title="View receipts" />
            {!whatsappPhone && (
              <p className="col-span-2 px-1 text-[13px] text-ink/65">We reply from 07:00 to 22:00 WAT.</p>
            )}
          </div>

          {loadErr && (
            <div
              role="alert"
              className="rise order-2 flex items-center gap-3 rounded-card bg-danger-soft py-2 pl-5 pr-3 text-[13px] font-semibold text-danger"
            >
              <Icon name="alert" size={18} />
              <span className="min-w-0 flex-1">Couldn’t load your past tickets.</span>
              <button type="button" onClick={load} className="min-h-11 px-2 font-bold underline">
                Retry
              </button>
            </div>
          )}

          <section
            id="support-cases"
            className="surface rise order-4 min-w-0 scroll-mt-24 overflow-hidden"
            style={step(3)}
          >
            <div className="flex items-center justify-between gap-2 px-5 py-4">
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Your tickets and disputes</h2>
              <span className="num rounded-lg bg-well px-2.5 py-0.5 text-xs font-bold text-ink/72">
                {caseCount}
              </span>
            </div>

            {!data || caseCount === 0 ? (
              <div className="border-t border-line px-5 py-5">
                <p className="text-sm font-bold text-ink">Nothing here yet</p>
                <p className="mt-1 text-[13px] text-ink/65">
                  Tickets and order disputes show here with their status.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {data.tickets.map((t) => (
                  <li key={`t-${t.id}`} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-ink">{t.subject}</p>
                      <StatusBadge status={t.status} size="xs" />
                    </div>
                    <p className="mt-1 line-clamp-2 break-words text-[13px] leading-relaxed text-ink/72">{t.body}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink/65">
                      <span className="num">{formatNigeriaDateTime(t.createdAt)}</span>
                      {t.orderRef && <OrderLink orderRef={t.orderRef} />}
                    </div>
                  </li>
                ))}

                {data.disputes.map((d) => (
                  <li key={`d-${d.id}`} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-ink">
                        Dispute · {SERVICE_NAMES[d.service] || d.service}{" "}
                        <span className="num">({formatNaira(d.amount, { compact: true })})</span>
                      </p>
                      <StatusBadge status={d.status} size="xs" />
                    </div>
                    <p className="mt-1 break-words text-[13px] leading-relaxed text-ink/72">{d.reason}</p>
                    {d.resolution && (
                      <p className="mt-2 rounded-control bg-success-soft px-3 py-2 text-xs text-success">
                        Resolution: {d.resolution}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink/65">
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
    </PageShell>
  );
}

function ContactTile({ href, glyph, title }: { href: string; glyph: GlyphName; title: string }) {
  const body = (
    <>
      <Glyph name={glyph} size={30} />
      <span className="text-[15px] font-bold">{title}</span>
    </>
  );
  const className = "surface surface-interactive rise flex min-h-28 min-w-0 flex-col justify-between gap-4 p-4 text-ink";
  return href.startsWith("#") ? (
    <a href={href} className={className}>
      {body}
    </a>
  ) : (
    <Link href={href} className={className}>
      {body}
    </Link>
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
