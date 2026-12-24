"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem } from "@/lib/pin-feedback";
import { Input } from "@/components/ui/Input";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { API_ORIGIN } from "@/lib/domains";
import { CopyButton, Pill } from "@/components/settings/SettingsUI";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
};

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  { icon: "tag", title: "Wholesale rates", text: "Applied to your purchases automatically." },
  { icon: "code", title: "API keys", text: "Up to 5 active keys for your own apps." },
  { icon: "server", title: "Three endpoints", text: "Buy data, buy airtime and check order status." },
];

export function AgentConsoleView() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [name, setName] = useState("Production");
  const [pin, setPin] = useState("");
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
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
      const problem = res.ok ? null : readPinProblem(data);
      setPinProblem(problem);
      if (problem) return;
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
        title="Agent tools are unavailable"
        message="We couldn’t verify your agent access. Please retry."
        onRetry={() => {
          setLoadError(false);
          void load();
        }}
      />
    );
  }

  if (allowed === null) {
    return <SkeletonPage variant="panel" />;
  }

  if (!allowed) {
    const pct = Math.min(100, Math.max(0, (volume / Math.max(1, threshold)) * 100));
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-4 sm:px-5 lg:space-y-5 lg:px-7 lg:py-6">
        <h1 className="sr-only">Agent and API</h1>
        <section className="surface rise p-5 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Progress to agent tier</h2>
            <Pill tone="info">{pct.toFixed(0)}%</Pill>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            Wholesale rates and API keys unlock automatically once your lifetime spend reaches{" "}
            <span className="num font-semibold text-ink">
              {formatNaira(threshold, { compact: true })}
            </span>
            .
          </p>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-well"
            role="progressbar"
            aria-label="Progress to agent tier"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
          >
            <div className="grow-x h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
          </div>
          <div className="num mt-2 flex justify-between text-xs text-ink/65">
            <span>{formatNaira(volume, { compact: true })}</span>
            <span>Goal {formatNaira(threshold, { compact: true })}</span>
          </div>
          <ButtonLink href="/referrals" variant="ghost" className="mt-4">
            See referrals
          </ButtonLink>
        </section>
        <Benefits />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-5 lg:px-7 lg:py-6 xl:px-9">
      <h1 className="sr-only">Agent and API</h1>
      <div className="grid items-start gap-4 lg:gap-5 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-8">
          <p className="rise flex items-start gap-2 rounded-control bg-success-soft px-4 py-3 text-sm font-medium text-success">
            <Icon name="check-circle" size={18} className="mt-px shrink-0" />
            You have agent access. Purchases use wholesale rates automatically.
          </p>

          <section className="surface rise p-5 [--i:1] lg:p-6" data-reveal>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                createKey();
              }}
              className="space-y-4"
            >
              <h2 className="text-base font-semibold text-ink">Create an API key</h2>
              <Input label="Label" value={name} onChange={(e) => setName(e.target.value)} />
              <PinField
                label="Transaction PIN"
                hint="Required to create a key."
                value={pin}
                onChange={setPin}
                problem={pinProblem}
                onResetDone={() => setPinProblem(null)}
                className="max-w-sm"
              />
              {error && (
                <p className="flex items-start gap-1.5 text-[13px] font-medium text-danger" role="alert">
                  <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}
              <Button type="submit" loading={pending} disabled={pending || pin.length < 4}>
                Generate key
              </Button>
            </form>
            {rawKey && (
              <div className="rise mt-4 rounded-control bg-warning-soft p-4 [--i:0]" role="status">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-warning">
                    Copy this key now. It is shown only once.
                  </p>
                  <CopyButton value={rawKey} label="Copy API key" />
                </div>
                <p className="font-code mt-2 break-all text-sm text-ink">{rawKey}</p>
              </div>
            )}
          </section>

          <section className="surface rise overflow-hidden [--i:2]" data-reveal>
            <h2 className="px-5 pb-3 pt-5 text-base font-semibold text-ink">Active keys</h2>
            {keys.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-ink/65">No keys yet. Create one above.</p>
            ) : (
              <>
              <table className="data-table max-xl:hidden">
                <thead>
                  <tr>
                    <th scope="col">Label</th>
                    <th scope="col">Key</th>
                    <th scope="col">Created</th>
                    <th scope="col">Last used</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td className="max-w-40 break-words font-semibold">{k.name}</td>
                      <td className="font-code">{k.keyPrefix}…</td>
                      <td className="num">{formatNigeriaDateTime(k.createdAt, { dateOnly: true })}</td>
                      <td className="num">
                        {k.lastUsedAt
                          ? formatNigeriaDateTime(k.lastUsedAt, { dateOnly: true })
                          : "Never"}
                      </td>
                      <td className="text-right">
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => revoke(k.id)}
                          aria-label={`Revoke ${k.name}`}
                        >
                          Revoke
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="xl:hidden">
                {keys.map((k) => (
                  <li key={k.id}>
                    <div className="list-row px-5">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold text-ink">{k.name}</p>
                        <p className="font-code text-xs text-ink/72">{k.keyPrefix}…</p>
                        <p className="num text-xs text-ink/65">
                          Created {formatNigeriaDateTime(k.createdAt, { dateOnly: true })}
                          {" · "}
                          {k.lastUsedAt
                            ? `Used ${formatNigeriaDateTime(k.lastUsedAt, { dateOnly: true })}`
                            : "Never used"}
                        </p>
                      </div>
                      <Button
                        variant="danger"
                        onClick={() => revoke(k.id)}
                        aria-label={`Revoke ${k.name}`}
                        className="shrink-0"
                      >
                        Revoke
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              </>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-4">
          <CodeSample />
          <Benefits />
        </div>
      </div>
    </div>
  );
}

function CodeSample() {
  const command = `curl -X POST ${API_ORIGIN}/v1/data \\
  -H "Authorization: Bearer dg_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"phone":"08030000000","planId":"PLAN_ID","pin":"YOUR_PIN"}'`;
  // Reference only: not runnable, so it stays out of the copied command.
  const reference = `POST ${API_ORIGIN}/v1/airtime
  { "phone", "amount", "pin" }

GET  ${API_ORIGIN}/v1/status?orderRef=DG-…`;

  return (
    <section className="forest-card rise p-5 [--i:2]" data-reveal>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-white">Public API v1</h2>
        <CopyButton value={command} label="Copy curl command" />
      </div>
      <pre className="font-code mt-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-moss-light">
        {`${command}\n\n${reference}`}
      </pre>
    </section>
  );
}

export function Benefits() {
  return (
    <section className="surface rise p-5 [--i:3]" data-reveal>
      <h2 className="text-base font-semibold text-ink">What agents get</h2>
      <ul className="mt-4 space-y-4">
        {BENEFITS.map((b) => (
          <li key={b.title} className="flex items-center gap-3">
            <span className="icon-tile shrink-0">
              <Icon name={b.icon} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{b.title}</p>
              <p className="text-[13px] text-ink/65">{b.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
