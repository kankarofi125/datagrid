"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, GOVERNANCE_TABS } from "@/components/admin/AdminSubTabs";
import { DesktopOnly, MobileOnly } from "@/components/layout/Responsive";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";

type Log = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorPhone?: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
};

function AuditDiffDetails({ before, after }: { before: unknown; after: unknown }) {
  if (before == null && after == null) return null;
  return (
    <details className="mt-2 group">
      <summary className="font-mono-num inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink/65 transition hover:border-green/35 hover:text-green">
        <span>Inspect diff</span>
        <span className="transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <pre className="font-mono-num mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-line/70 bg-paper/75 p-2.5 text-[11px] leading-relaxed text-ink/70 lg:text-xs">
        {JSON.stringify({ before, after }, null, 2)}
      </pre>
    </details>
  );
}

export default function AdminAuditPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/audit")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => setLogs(d.logs || []))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  if (loading) {
    return <SkeletonPage variant="adminTable" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Audit log could not load"
        message="Unable to load audit events. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={GOVERNANCE_TABS} ariaLabel="Settings and audit sections" />
      <AdminPageHeader description="Immutable staff activity log covering logins, approvals, and configuration changes." />

      <MobileOnly>
        <Card as="ul" className="divide-y divide-line">
          {logs.map((l) => (
            <li key={l.id} className="px-3.5 py-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 break-words font-semibold text-ink">
                  {l.action}{" "}
                  <span className="font-mono-num text-xs font-normal text-ink/50">
                    {l.entityType}
                    {l.entityId ? `:${l.entityId.slice(0, 8)}` : ""}
                  </span>
                </p>
                <p className="font-mono-num shrink-0 whitespace-nowrap text-[11px] text-ink/48">
                  {formatNigeriaDateTime(l.createdAt)}
                </p>
              </div>
              <p className="mt-1 text-xs text-ink/60">
                Actor: <span className="font-mono-num">{l.actorPhone || "system"}</span>
              </p>
              <AuditDiffDetails before={l.before} after={l.after} />
            </li>
          ))}
          {logs.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-ink/50">No audit events</li>
          )}
        </Card>
      </MobileOnly>

      <DesktopOnly>
        <Card
          role="region"
          aria-label="Admin audit trail"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {["TIMESTAMP", "ACTION & ENTITY", "ACTOR", "CHANGES"].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="font-mono-num whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold tracking-wider text-ink/52"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-line align-top last:border-0 hover:bg-ink/[0.02]">
                  <td className="font-mono-num whitespace-nowrap px-4 py-3 text-xs text-ink/55">
                    {formatNigeriaDateTime(l.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{l.action}</p>
                    <p className="font-mono-num mt-0.5 text-xs text-ink/52">
                      {l.entityType}
                      {l.entityId ? ` · ${l.entityId.slice(0, 12)}` : ""}
                    </p>
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-4 py-3 text-xs text-ink/70">
                    {l.actorPhone || "system"}
                  </td>
                  <td className="px-4 py-2.5">
                    {l.before != null || l.after != null ? (
                      <AuditDiffDetails before={l.before} after={l.after} />
                    ) : (
                      <span className="font-mono-num text-xs text-ink/35">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-sm text-ink/55">
                    No audit events
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>
    </div>
  );
}
