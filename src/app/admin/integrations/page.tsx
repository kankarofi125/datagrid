"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, INFRA_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";

type Row = {
  id: string;
  name: string;
  category: string;
  status: string;
  detail: string;
};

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

  if (loading) {
    return <SkeletonPage variant="adminTable" />;
  }

  if (loadError) {
    return (
      <LoadFailure
        title="Integrations could not load"
        message="Unable to load integration status. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={INFRA_TABS} ariaLabel="Providers and rails sections" />
      <AdminPageHeader
        description="Database, cache, messaging, payments, and VTU rails status at a glance."
        actions={
          <Link
            href="/admin/providers"
            className="font-mono-num inline-flex min-h-9 items-center text-xs font-semibold text-green hover:underline lg:text-[13px]"
          >
            VTU Providers →
          </Link>
        }
      />

      <MobileOnly>
        <ul className="surface overflow-hidden">
          {rows.map((r, i) => (
            <li
              key={r.id}
              className={cn("px-3.5 py-3", i > 0 && "border-t border-line")}
            >
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 truncate text-[13px] font-semibold text-ink">{r.name}</p>
                <StatusBadge status={r.status} size="xs" />
              </div>
              <p className="font-mono-num mt-1 break-words text-[11px] text-ink/58">
                {r.category} · {r.detail}
              </p>
            </li>
          ))}
        </ul>
      </MobileOnly>

      <DesktopOnly>
        <Card
          role="region"
          aria-label="Platform integrations status"
          tabIndex={0}
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-ink/[0.03]">
                {["NAME", "CATEGORY", "STATUS", "DETAIL"].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="font-mono-num whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold tracking-wider text-ink/52 lg:px-5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-ink/[0.02]">
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink lg:px-5">
                    {r.name}
                  </td>
                  <td className="font-mono-num whitespace-nowrap px-4 py-3 text-xs text-ink/58 lg:px-5">
                    {r.category}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 lg:px-5">
                    <StatusBadge status={r.status} size="xs" />
                  </td>
                  <td className="font-mono-num break-words px-4 py-3 text-xs text-ink/65 lg:px-5 xl:text-[13px]">
                    {r.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </DesktopOnly>
    </div>
  );
}
