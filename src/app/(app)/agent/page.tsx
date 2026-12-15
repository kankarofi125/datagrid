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

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
};

export default function AgentPage() {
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
