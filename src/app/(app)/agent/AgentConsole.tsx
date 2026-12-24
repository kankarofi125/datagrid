"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { PinField } from "@/components/auth/PinField";
import { readPinProblem, type PinProblem, type PinReply } from "@/lib/pin-feedback";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { PageShell } from "@/components/motion/PageChrome";
import { AgentSkeleton } from "@/components/agent/AgentSkeleton";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import { formatNigeriaDateTime } from "@/lib/time";
import { LoadFailure } from "@/components/ui/Skeleton";
import { API_ORIGIN } from "@/lib/domains";
import { CopyButton } from "@/components/settings/SettingsUI";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
};

const BENEFITS = [
  { title: "Wholesale rates", text: "Applied to your purchases automatically." },
  { title: "API keys", text: "Up to 5 active keys for your own apps." },
  { title: "Three endpoints", text: "Buy data, buy airtime and check order status." },
];

export function AgentConsoleView() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [name, setName] = useState("Production");
  const [pin, setPin] = useState("");
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinProblem, setPinProblem] = useState<PinProblem | null>(null);
  const [revoking, setRevoking] = useState<KeyRow | null>(null);
  const [revokeError, setRevokeError] = useState(false);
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
      let res: Response;
      let data: PinReply & { rawKey?: string };
      try {
        res = await fetch("/api/agent/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, pin }),
        });
        data = await res.json();
      } catch {
        // The key may exist, but its secret is shown once and that answer is lost.
        setError("No answer yet. If a new key is in the list below, revoke it and create another.");
        void load();
        return;
      }
      const problem = res.ok ? null : readPinProblem(data);
      setPinProblem(problem);
      if (problem) return;
      if (!res.ok) {
        setError(data.error || "The key could not be created. Try again.");
        return;
      }
      setRawKey(data.rawKey ?? null);
      setPin("");
      load();
    });
  }

  function revoke(id: string) {
    setRevoking(null);
    setRevokeError(false);
    start(async () => {
      const done = await fetch(`/api/agent/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" }).then(
        (r) => r.ok,
        () => false
      );
      setRevokeError(!done);
      await load();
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
    return <AgentSkeleton />;
  }

  if (!allowed) {
    const pct = Math.min(100, Math.max(0, (volume / Math.max(1, threshold)) * 100));
    return (
      <PageShell>
        <h1 className="sr-only">Agent and API</h1>
        <div className="bento lg:grid-cols-12">
          <section className="forest-card grid-mark rise flex flex-col items-start p-5 lg:col-span-8 lg:min-h-[380px] lg:p-8">
            <h2 className="text-[15px] font-semibold text-ink/72">Progress to agent tier</h2>
            <p className="display num mt-3 text-[64px] text-ink">{pct.toFixed(0)}%</p>
            <p className="mt-3 max-w-md text-[15px] leading-snug text-ink/72">
              Wholesale rates and API keys unlock automatically once your lifetime spend reaches{" "}
              <span className="num font-bold text-ink">{formatNaira(threshold, { compact: true })}</span>.
            </p>
            <div className="mt-8 w-full lg:mt-auto">
              <div
                className="h-4 overflow-hidden rounded-[5px] bg-well"
                role="progressbar"
                aria-label="Progress to agent tier"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct)}
              >
                <div className="grow-x h-full rounded-[5px] bg-success-bright" style={{ width: `${pct}%` }} />
              </div>
              <div className="num mt-2 flex justify-between text-[13px] text-ink/72">
                <span>{formatNaira(volume, { compact: true })}</span>
                <span>Goal {formatNaira(threshold, { compact: true })}</span>
              </div>
              <ButtonLink href="/referrals" variant="inverse" className="mt-4">
                See referrals
              </ButtonLink>
            </div>
          </section>
          <Benefits className="lg:col-span-4" />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <h1 className="sr-only">Agent and API</h1>
      <div className="bento xl:grid-cols-12 xl:items-start">
        <div className="min-w-0 space-y-gutter xl:col-span-7">
          <p className="rise flex items-start gap-2 rounded-card bg-success-soft px-5 py-4 text-sm font-semibold text-success">
            <Icon name="check-circle" size={18} className="mt-px shrink-0" />
            You have agent access. Purchases use wholesale rates automatically.
          </p>

          <section className="surface rise p-5 [--i:1] lg:p-6">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                createKey();
              }}
              className="space-y-4"
            >
              <h2 className="display text-[26px] text-ink">Create an API key</h2>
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

          <section className="surface rise overflow-hidden [--i:2]">
            <h2 className="px-5 pb-3 pt-5 text-[17px] font-bold tracking-[-0.02em] text-ink">Active keys</h2>
            {revokeError && (
              <p className="mx-5 mb-4 flex items-start gap-2 rounded-control bg-danger-soft px-3.5 py-3 text-[13px] font-semibold text-danger" role="alert">
                <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                We could not confirm that the key was revoked. If it is still in this list, it still works.
              </p>
            )}
            {keys.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-ink/65">No keys yet. Create one above.</p>
            ) : (
              <>
              <table className="data-table max-2xl:hidden">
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
                      <td><span className="font-code">{k.keyPrefix}…</span></td>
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
                          onClick={() => setRevoking(k)}
                          aria-label={`Revoke ${k.name}`}
                        >
                          Revoke
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="2xl:hidden">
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
                        onClick={() => setRevoking(k)}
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

        <div className="min-w-0 space-y-gutter xl:col-span-5">
          <CodeSample />
          <Benefits />
        </div>
      </div>

      <Sheet open={Boolean(revoking)} onClose={() => setRevoking(null)} title="Revoke this key?">
        {revoking && (
          <>
            <p className="text-sm leading-relaxed text-ink/72">
              Apps that use <span className="font-semibold text-ink">{revoking.name}</span> stop working at
              once. This cannot be undone.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button type="button" variant="ghost" onClick={() => setRevoking(null)}>
                Keep it
              </Button>
              <Button type="button" variant="danger" disabled={pending} onClick={() => revoke(revoking.id)}>
                Revoke
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </PageShell>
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
    <section className="forest-card rise p-5 [--i:2] lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Public API v1</h2>
        <CopyButton value={command} label="Copy curl command" />
      </div>
      <pre className="font-code mt-3 whitespace-pre-wrap break-words rounded-control bg-well p-4 text-xs leading-relaxed text-ink">
        {`${command}\n\n${reference}`}
      </pre>
    </section>
  );
}

export function Benefits({ className }: { className?: string }) {
  return (
    <section className={cn("moss-panel rise p-5 [--i:3] lg:p-6", className)}>
      <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">What agents get</h2>
      <ul className="mt-2 divide-y divide-line">
        {BENEFITS.map((b) => (
          <li key={b.title} className="py-4 last:pb-0">
            <p className="display text-[22px] text-ink">{b.title}</p>
            <p className="mt-1 text-[13px] leading-snug text-ink/72">{b.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
