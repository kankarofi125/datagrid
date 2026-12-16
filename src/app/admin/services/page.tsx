"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSubTabs, PLANS_TABS } from "@/components/admin/AdminSubTabs";
import { LoadFailure, SkeletonPage } from "@/components/ui/Skeleton";
import { formatNaira } from "@/lib/money";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { cn } from "@/lib/cn";

type Catalog = {
  networks: { code: string; name: string; status: string; isActive: boolean; uptimePct: number }[];
  plans: {
    id: string;
    name: string;
    type: string;
    network: string;
    retailPrice: number;
    isActive: boolean;
  }[];
  billers: { id: string; code: string; name: string; category: string; isActive: boolean }[];
  providers: { code: string; name: string; role: string; isActive: boolean; successRate: number }[];
};

export default function AdminServicesPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [data, setData] = useState<Catalog | null>(null);
  const [showAllPlans, setShowAllPlans] = useState(false);
  const [showAllBillers, setShowAllBillers] = useState(false);

  const load = useCallback(() => {
    setLoadError(false);
    fetch("/api/admin/services")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => load());
    return () => cancelAnimationFrame(frame);
  }, [load]);

  if (loading) return <SkeletonPage variant="adminCards" />;
  if (loadError || !data) {
    return (
      <LoadFailure
        title="Services catalog unavailable"
        message="Unable to load services catalog. Please retry."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  const mobilePlans = showAllPlans ? data.plans : data.plans.slice(0, 12);
  const mobileBillers = showAllBillers ? data.billers : data.billers.slice(0, 12);

  return (
    <div className="space-y-4 lg:space-y-5">
      <AdminSubTabs tabs={PLANS_TABS} ariaLabel="Plans and catalog sections" />
      <AdminPageHeader
        description="Live network uptime, active catalog plans, and configured billers."
        actions={
          <Link
            href="/admin/rates"
            className="font-mono-num inline-flex min-h-9 items-center text-xs font-semibold tracking-wide text-green hover:underline lg:text-[13px]"
          >
            Edit pricing →
          </Link>
        }
      />

      <MobileOnly>
        <div className="space-y-3">
          <Section title={`NETWORKS (${data.networks.length})`}>
            {data.networks.map((n, i) => (
              <Row key={n.code} i={i} left={n.name} right={`${n.status} · ${n.uptimePct}%`} />
            ))}
          </Section>

          <Section
            title={`DATA PLANS (${data.plans.length})`}
            footer={
              data.plans.length > 12 ? (
                <button
                  type="button"
                  onClick={() => setShowAllPlans((v) => !v)}
                  className="font-mono-num w-full py-2.5 text-center text-xs font-semibold text-green"
                >
                  {showAllPlans
                    ? "Show fewer plans"
                    : `Show all ${data.plans.length} plans`}
                </button>
              ) : null
            }
          >
            {mobilePlans.map((p, i) => (
              <Row
                key={p.id}
                i={i}
                left={`${p.network} ${p.name}`}
                right={formatNaira(p.retailPrice, { compact: true })}
              />
            ))}
          </Section>

          <Section
            title={`BILLERS (${data.billers.length})`}
            footer={
              data.billers.length > 12 ? (
                <button
                  type="button"
                  onClick={() => setShowAllBillers((v) => !v)}
                  className="font-mono-num w-full py-2.5 text-center text-xs font-semibold text-green"
                >
                  {showAllBillers
                    ? "Show fewer billers"
                    : `Show all ${data.billers.length} billers`}
                </button>
              ) : null
            }
          >
            {mobileBillers.map((b, i) => (
              <Row
                key={b.id}
                i={i}
                left={b.name}
                right={`${b.category}${b.isActive ? "" : " · OFF"}`}
              />
            ))}
          </Section>

          <Section title={`VTU PROVIDERS (${data.providers.length})`}>
            {data.providers.map((p, i) => (
              <Row
                key={p.code}
                i={i}
                left={p.name}
                right={`${p.role} · ${p.isActive ? `${p.successRate}%` : "OFF"}`}
              />
            ))}
          </Section>
        </div>
      </MobileOnly>

      <DesktopOnly>
        <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
          <Panel title={`NETWORKS (${data.networks.length})`}>
            <table className="w-full text-[13px]">
              <tbody>
                {data.networks.map((n) => (
                  <tr key={n.code} className="border-b border-line last:border-0">
                    <td className="py-2.5 pr-2 font-medium text-ink">{n.name}</td>
                    <td className="font-mono-num whitespace-nowrap py-2.5 text-right text-xs text-ink/65">
                      {n.status} · {n.uptimePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel title={`DATA PLANS (${data.plans.length})`}>
            <div className="max-h-[420px] overflow-y-auto pr-1">
              <table className="w-full text-[13px]">
                <tbody>
                  {data.plans.map((p) => (
                    <tr key={p.id} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-2">
                        <span className="font-medium text-ink">{p.name}</span>
                        <span className="font-mono-num ml-2 text-[11px] text-ink/48">
                          {p.network} · {p.type}
                        </span>
                      </td>
                      <td className="font-mono-num whitespace-nowrap py-2.5 text-right font-semibold tabular-nums">
                        {formatNaira(p.retailPrice, { compact: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title={`BILLERS (${data.billers.length})`}>
            <div className="max-h-[420px] overflow-y-auto pr-1">
              <table className="w-full text-[13px]">
                <tbody>
                  {data.billers.map((b) => (
                    <tr key={b.id} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-2 font-medium text-ink">{b.name}</td>
                      <td className="font-mono-num whitespace-nowrap py-2.5 text-right text-xs text-ink/55">
                        {b.category}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title={`VTU PROVIDERS (${data.providers.length})`} className="lg:col-span-2 xl:col-span-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.providers.map((p) => (
                <div key={p.code} className="rounded-xl border border-line bg-paper/45 px-4 py-3">
                  <p className="font-semibold text-ink">{p.name}</p>
                  <p className="font-mono-num mt-1 text-xs text-ink/55">
                    {p.role} · {p.isActive ? "ACTIVE" : "OFF"} · {p.successRate}%
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </DesktopOnly>
    </div>
  );
}

function Section({
  title,
  children,
  footer,
}: {
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="surface overflow-hidden">
      <p className="font-mono-num border-b border-line bg-[#faf9f6] px-3.5 py-2 text-[11px] font-semibold tracking-wider text-ink/52">
        {title}
      </p>
      <ul>{children}</ul>
      {footer ? <div className="border-t border-line">{footer}</div> : null}
    </div>
  );
}

function Row({ i, left, right }: { i: number; left: string; right: string }) {
  return (
    <li
      className={cn(
        "flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-[13px]",
        i > 0 && "border-t border-line"
      )}
    >
      <span className="min-w-0 truncate font-medium text-ink">{left}</span>
      <span className="font-mono-num shrink-0 text-xs text-ink/60 tabular-nums">{right}</span>
    </li>
  );
}

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface p-4 lg:p-5", className)}>
      <h2 className="font-mono-num mb-3 text-[11px] font-semibold tracking-widest text-ink/55 lg:text-xs">
        {title}
      </h2>
      {children}
    </section>
  );
}
