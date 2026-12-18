"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { DigitField } from "@/components/ui/DigitField";
import { Input } from "@/components/ui/Input";
import { MobileOnly, DesktopOnly, PageHeader } from "@/components/layout/Responsive";
import { MotionMobileHeader } from "@/components/motion/PageChrome";
import { Reveal } from "@/components/motion/Reveal";
import { formatNaira } from "@/lib/money";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { Card, CardHeading } from "@/components/ui/Card";
import { API_ORIGIN } from "@/lib/domains";
import { isAgentApiEnabled } from "@/lib/features";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
};

export default function AgentPage() {
  if (!isAgentApiEnabled()) {
    return <AgentComingSoonView />;
  }
  return <AgentConsoleView />;
}

function AgentComingSoonView() {
  const blurredPreview = (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none space-y-5 opacity-55 blur-[6px]"
    >
      <div className="wallet-card rounded-[24px] p-6 text-white">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
            Wholesale + Developer API
          </p>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
            Reseller Tier
          </span>
        </div>
        <p className="mt-3 text-sm text-white/80">
          Automated wholesale VTU pricing, live bearer API keys, and dedicated webhook settlement.
        </p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/14">
          <div className="h-full w-2/3 rounded-full bg-[#4ade80]" />
        </div>
      </div>

      <Card className="p-5">
        <CardHeading kicker="Agent tools" title="Create API key" />
        <div className="mt-4 space-y-3">
          <div className="h-11 rounded-xl border border-ink/10 bg-[#f8f7f3]" />
          <div className="grid grid-cols-4 gap-2">
            <div className="h-11 rounded-xl border border-ink/10 bg-[#f8f7f3]" />
            <div className="h-11 rounded-xl border border-ink/10 bg-[#f8f7f3]" />
            <div className="h-11 rounded-xl border border-ink/10 bg-[#f8f7f3]" />
            <div className="h-11 rounded-xl border border-ink/10 bg-[#f8f7f3]" />
          </div>
          <div className="h-10 w-36 rounded-xl bg-[#072d20]" />
        </div>
      </Card>

      <section className="surface-deep p-5">
        <p className="font-mono-num text-[10px] tracking-widest text-amber">
          PUBLIC API · v1
        </p>
        <pre className="mt-3 overflow-hidden font-mono-num text-[11px] leading-relaxed text-paper/80">
{`POST ${API_ORIGIN}/v1/data
POST ${API_ORIGIN}/v1/airtime
GET  ${API_ORIGIN}/v1/status

Authorization: Bearer dg_live_••••••••`}
        </pre>
      </section>
    </div>
  );

  const lockCard = (
    <div className="w-full max-w-md rounded-[24px] border border-ink/[0.11] bg-white/92 p-6 text-center shadow-[0_28px_70px_-24px_rgba(4,24,16,0.34)] backdrop-blur-xl sm:p-7">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#104833] to-[#072d20] text-[#86efac] shadow-[0_10px_24px_-12px_rgba(7,45,32,0.8)]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="4" y="11" width="16" height="10" rx="2.5" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </div>

      <span className="font-mono-num mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber/35 bg-amber/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8a5608]">
        Coming Soon
      </span>

      <h2 className="mt-3 text-xl font-bold tracking-[-0.025em] text-ink">
        Agent &amp; Developer API
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/60">
        Wholesale reseller pricing and programmatic API keys are not active yet. We’re preparing this console for an upcoming release.
      </p>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Link
          href="/dashboard"
          className="pressable inline-flex min-h-11 items-center justify-center rounded-xl bg-[#072d20] px-5 text-xs font-semibold text-white shadow-[0_10px_20px_-12px_rgba(7,45,32,0.75)] transition hover:bg-[#0e4230]"
        >
          Back to Dashboard
        </Link>
        <Link
          href="/services"
          className="pressable inline-flex min-h-11 items-center justify-center rounded-xl border border-ink/12 bg-[#f5f4ef] px-5 text-xs font-semibold text-ink/75 transition hover:bg-white hover:text-ink"
        >
          Explore Services
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Reseller tier" title="Agent & API" />
          <div className="relative overflow-hidden rounded-[26px]">
            {blurredPreview}
            <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
              {lockCard}
            </div>
          </div>
        </div>
      </MobileOnly>
      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <PageHeader
            kicker="Reseller Console"
            title="Agent & Developer API"
            description="Wholesale VTU rates, live API keys, and programmatic endpoints."
          />
          <div className="relative max-w-2xl overflow-hidden rounded-[26px]">
            {blurredPreview}
            <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
              {lockCard}
            </div>
          </div>
        </div>
      </DesktopOnly>
    </>
  );
}

function AgentConsoleView() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [name, setName] = useState("Production");
  const [pin, setPin] = useState("");
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [volume, setVolume] = useState(0);
  const [threshold, setThreshold] = useState(500000);
  const [loadError, setLoadError] = useState(false);

  async function load() {
    try {
      const [referralResponse, keysResponse] = await Promise.all([
        fetch("/api/referrals"),
        fetch("/api/agent/keys"),
      ]);
      if (!referralResponse.ok) throw new Error("Agent status request failed");

      const referralData = await referralResponse.json();
      const keyData = await keysResponse.json();
      setAllowed(Boolean(referralData.isAgent));
      setVolume(referralData.lifetimeVolume || 0);
      setThreshold(referralData.agentThreshold || 500000);
      if (keyData.keys) setKeys(keyData.keys);
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function createKey() {
    start(async () => {
      setError(null);
      setRawKey(null);
      if (pin.length < 4) {
        setError("Enter your 4-digit transaction PIN");
        return;
      }
      const res = await fetch("/api/agent/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed");
        return;
      }
      setRawKey(data.rawKey);
      setPin("");
      load();
    });
  }

  function revoke(id: string) {
    start(async () => {
      await fetch(`/api/agent/keys?id=${id}`, { method: "DELETE" });
      load();
    });
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Agent desk is unavailable"
        message="We couldn’t verify your agent access. Please retry."
        onRetry={() => {
          setLoadError(false);
          void load();
        }}
      />
    );
  }

  if (allowed === null) {
    return <SkeletonPage variant="form" />;
  }

  if (!allowed) {
    const pct = Math.min(100, Math.max(0, (volume / Math.max(1, threshold)) * 100));
    return (
      <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
        <MotionMobileHeader kicker="Reseller tier" title="Agent & API" />
        <div className="wallet-card max-w-xl rounded-[24px] p-6 text-white lg:p-7">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f2a63d]">
              Unlock Wholesale + API
            </p>
            <span className="rounded-full border border-emerald-400/25 bg-emerald-400/15 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#86efac]">
              {pct.toFixed(0)}% complete
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/78">
            Agent tier unlocks wholesale VTU pricing and reseller API keys automatically once your lifetime volume reaches{" "}
            <strong className="font-num text-white">
              {formatNaira(threshold, { compact: true })}
            </strong>
            .
          </p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/14">
            <div
              className="h-full rounded-full bg-[#4ade80] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between font-mono-num text-xs text-white/70">
            <span>{formatNaira(volume, { compact: true })}</span>
            <span>Goal {formatNaira(threshold, { compact: true })}</span>
          </div>
          <Link
            href="/referrals"
            className="pressable mt-5 inline-flex h-[42px] items-center rounded-[13px] bg-[#f9f8f3] px-5 text-[13px] font-bold text-[#052318] shadow-sm transition hover:bg-white"
          >
            View referral progress →
          </Link>
        </div>
      </div>
    );
  }

  const body = (
    <div className="space-y-6">
      <div className="surface border-green/30 bg-green/5 p-4 text-sm">
        You have agent access. Retail buys use wholesale rates automatically. Use API keys for
        automation.
      </div>

      <Card className="p-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            createKey();
          }}
        >
          <CardHeading kicker="Agent tools" title="Create API key" />
          <div className="mt-3 space-y-3">
            <Input
              label="Label"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <DigitField
              label="Transaction PIN (required to issue a key)"
              length={4}
              value={pin}
              onChange={setPin}
              masked
            />
            <Button type="submit" disabled={pending || pin.length < 4}>
              Generate key
            </Button>
          </div>
          {rawKey && (
            <div className="mt-4 rounded-xl border border-amber bg-amber/10 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-ink/65">
                  Copy now — shown once
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(rawKey);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 1500);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="pressable min-h-8 rounded-lg bg-green-deep px-2.5 font-mono-num text-[10px] font-semibold text-paper"
                >
                  {copiedKey ? "Copied ✓" : "Copy key"}
                </button>
              </div>
              <p className="font-mono-num mt-1.5 break-all text-sm font-semibold text-ink">
                {rawKey}
              </p>
            </div>
          )}
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        </form>
      </Card>

      <section>
        <h2 className="font-mono-num mb-2 text-[11px] tracking-widest text-ink/45">
          ACTIVE KEYS
        </h2>
        {keys.length === 0 ? (
          <p className="text-sm text-ink/50">No keys yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-3 px-3 py-3">
                <div>
                  <p className="font-semibold">{k.name}</p>
                  <p className="font-mono-num text-xs text-ink/50">{k.keyPrefix}…</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => revoke(k.id)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="surface-deep p-5">
        <p className="font-mono-num text-[10px] tracking-widest text-amber">
          PUBLIC API · v1
        </p>
        <pre className="mt-3 overflow-x-auto font-mono-num text-[11px] leading-relaxed text-paper/80">
{`POST ${API_ORIGIN}/v1/data
POST ${API_ORIGIN}/v1/airtime
GET  ${API_ORIGIN}/v1/status

Authorization: Bearer dg_live_…
Body: { "phone", "planId", "pin" }`}
        </pre>
      </section>
    </div>
  );

  return (
    <>
      <MobileOnly>
        <div className="space-y-4 px-4 pb-6 pt-4 sm:px-5">
          <MotionMobileHeader kicker="Reseller" title="Agent & API" />
          <Reveal delay={60}>{body}</Reveal>
        </div>
      </MobileOnly>
      <DesktopOnly>
        <div className="px-7 py-6 xl:px-9">
          <PageHeader
            kicker="Reseller Console"
            title="Agent & Developer API"
            description="Wholesale VTU rates, live API keys, and programmatic endpoints."
          />
          <Reveal delay={100}>
            <div className="max-w-2xl">{body}</div>
          </Reveal>
        </div>
      </DesktopOnly>
    </>
  );
}
