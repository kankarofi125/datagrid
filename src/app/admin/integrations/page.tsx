"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { LoadError, PageSkeleton, TABLE_SCROLL } from "@/components/admin/tables";
import { EmptyState, ROWS_IN } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useEntrance } from "@/components/buy/useEntrance";

type Row = {
  id: string;
  name: string;
  category: string;
  status: string;
  detail: string;
};

/** What each integration does, by the id the API returns. */
const PURPOSE: Record<string, string> = {
  database: "Stores accounts, wallets and orders",
  redis: "Shared cache and rate limits",
  "otp-phone": "Sends one-time codes by SMS and WhatsApp",
  "email-brevo": "Sends email codes and receipts",
  payrant: "Dedicated bank accounts and checkout",
  "webhook-payrant": "Tells us when a bank transfer arrives",
  paystack: "Wallet funding checkout",
  flutterwave: "Wallet funding checkout",
  monnify: "Wallet funding",
  "webhook-alrahuz": "Reports order results from Alrahuz",
  "prembly-identity": "Identity verification checks",
};

function purposeOf(r: Row): string {
  return PURPOSE[r.id] ?? (r.id.startsWith("vtu-") ? "Fulfils customer orders" : r.category);
}

/** Map API states onto badge tones and plain words. */
function State({ status }: { status: string }) {
  const map: Record<string, { tone: string; label: string }> = {
    UP: { tone: "UP", label: "Up" },
    MISCONFIGURED: { tone: "DOWN", label: "Misconfigured" },
    SIMULATE: { tone: "SIMULATE", label: "Simulated" },
  };
  const hit = map[status];
  return <StatusBadge status={hit?.tone ?? status} label={hit?.label} size="xs" />;
}

export default function AdminIntegrationsPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/integrations")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setRows(d.integrations || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  const rowsKey = loading ? "" : "rails";
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  if (loading) {
    return <PageSkeleton />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Integrations could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="rise-group space-y-4">
      <AdminPageHeader
        description="Whether each connected service is set up, and what it is for."
        actions={
          <ButtonLink href="/admin/providers" size="sm" variant="ghost" className="max-lg:h-11">
            View providers
          </ButtonLink>
        }
      />

      {rows.length === 0 ? (
        <div className="surface">
          <EmptyState icon="server" title="No integrations reported" />
        </div>
      ) : (
        <>
          <ul className={cn("surface animate-none! overflow-hidden lg:hidden", rowsIn)}>
            {rows.map((r) => (
              <li key={r.id} className="border-b border-line px-4 py-3 last:border-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-[13px] font-semibold text-ink">{r.name}</p>
                  <State status={r.status} />
                </div>
                <p className="mt-0.5 text-xs text-ink/72">{purposeOf(r)}</p>
                <p className="num mt-0.5 break-all text-xs text-ink/60">{r.detail}</p>
              </li>
            ))}
          </ul>

          <div
            role="region"
            aria-label="Platform integrations status"
            tabIndex={0}
            className={cn("surface animate-none! hidden lg:block", TABLE_SCROLL)}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Integration</th>
                  <th scope="col">Used for</th>
                  <th scope="col">Status</th>
                  <th scope="col">Detail</th>
                </tr>
              </thead>
              <tbody className={rowsIn}>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="block font-semibold text-ink">{r.name}</span>
                      <span className="block text-xs text-ink/60">{r.category}</span>
                    </td>
                    <td>{purposeOf(r)}</td>
                    <td><State status={r.status} /></td>
                    <td className="num max-w-[320px] break-all text-ink/72">{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
