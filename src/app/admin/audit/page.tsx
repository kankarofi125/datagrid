"use client";

import { formatNigeriaDateTime } from "@/lib/time";

import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { FilterBar, LoadError, PageSkeleton, SearchForm, TABLE_SCROLL } from "@/components/admin/tables";
import { EmptyState, ROWS_IN } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Fragment, useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { useEntrance } from "@/components/buy/useEntrance";

type Log = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorPhone?: string | null;
  actorName?: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
};

const SALE_WORDS: Record<string, string> = {
  SALE_ON: "Put on sale",
  SALE_OFF: "Taken off sale",
};

/** "WALLET_CREDIT_REQUEST" → "Wallet credit request" */
function actionLabel(action: string) {
  if (action === "PRICES_CHANGE") return "Changed prices";
  if (SALE_WORDS[action]) return SALE_WORDS[action];
  const words = action.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function targetOf(log: Log) {
  // Prices and switches are logged by name, everything else by id.
  if (log.entityType === "Pricing" && log.entityId) return log.entityId;
  return `${log.entityType}${log.entityId ? ` ${log.entityId.slice(0, 12)}` : ""}`;
}

const hasChanges = (log: Log) =>
  !SALE_WORDS[log.action] && (log.before != null || log.after != null);

function Snapshot({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-medium text-ink/65">{title}</p>
      <pre className="font-code max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-control bg-well p-2.5 text-xs leading-relaxed text-ink">
        {value == null ? "Nothing recorded" : typeof value === "string" ? value : JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function PriceChanges({ before, after }: { before: object; after: object }) {
  const old = new Map(Object.entries(before));
  return (
    <dl className="max-h-80 overflow-auto rounded-control bg-well px-3.5 text-[13px]">
      {Object.entries(after).map(([name, price]) => (
        <div
          key={name}
          className="border-b border-line py-2.5 last:border-0 md:flex md:items-baseline md:justify-between md:gap-4"
        >
          <dt className="font-medium text-ink">{name}</dt>
          <dd className="num mt-0.5 text-ink/72 md:mt-0 md:text-right">
            {String(old.get(name) ?? "Not recorded")}
            <Icon name="arrow-right" size={13} className="mx-1.5 inline text-ink/65" />
            <span className="sr-only">changed to</span>
            <span className="font-semibold text-ink">{String(price)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Changes({ log }: { log: Log }) {
  const { before, after } = log;
  if (
    log.action === "PRICES_CHANGE" &&
    before && typeof before === "object" &&
    after && typeof after === "object"
  ) {
    return <PriceChanges before={before} after={after} />;
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Snapshot title="Before" value={log.before} />
      <Snapshot title="After" value={log.after} />
    </div>
  );
}

function ToggleButton({ open, onClick, controls }: { open: boolean; onClick: () => void; controls: string }) {
  return (
    <Button size="sm" variant="soft" className="max-lg:h-11 lg:h-8" onClick={onClick} aria-expanded={open} aria-controls={controls}>
      {open ? "Hide" : "Changes"}
      <Icon name={open ? "chevron-up" : "chevron-down"} size={15} />
    </Button>
  );
}

export default function AdminAuditPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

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

  const rowsKey = loading ? "" : "logs";
  const rowsIn = useEntrance(rowsKey) ? ROWS_IN : undefined;

  if (loading) {
    return <PageSkeleton />;
  }

  if (loadError) {
    return (
      <LoadError
        title="Audit log could not load"
        message="Check your connection and try again."
        onRetry={() => {
          setLoading(true);
          load();
        }}
      />
    );
  }

  const q = query.trim().toLowerCase();
  const visible = q
    ? logs.filter((l) =>
        [actionLabel(l.action), l.action, targetOf(l), l.actorName, l.actorPhone ?? "system"]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
    : logs;
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));

  return (
    <div className="rise-group space-y-gutter">
      <AdminPageHeader title="Audit trail" />
      <FilterBar>
        <SearchForm
          value={query}
          onChange={setQuery}
          label="Search the audit log"
          placeholder="Filter by action, person or target"
          className="lg:max-w-md"
        />
      </FilterBar>

      {visible.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon="search"
            title={logs.length === 0 ? "No audit events" : "No matching events"}
            action={
              q ? (
                <Button variant="ghost" onClick={() => setQuery("")}>
                  Clear filter
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <ul className={cn("surface animate-none! overflow-hidden lg:hidden", rowsIn)}>
            {visible.map((l) => (
              <li key={l.id} className="border-b border-line px-4 py-3 last:border-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">{actionLabel(l.action)}</p>
                    <p className="text-xs text-ink/72">
                      {l.actorName || l.actorPhone || "System"}
                    </p>
                    <p className="num break-all text-xs text-ink/65">{targetOf(l)}</p>
                    <p className="num text-xs text-ink/65">{formatNigeriaDateTime(l.createdAt)}</p>
                  </div>
                  {hasChanges(l) ? (
                    <ToggleButton open={openId === l.id} onClick={() => toggle(l.id)} controls={`m-${l.id}`} />
                  ) : null}
                </div>
                {openId === l.id ? (
                  <div id={`m-${l.id}`} className="rise mt-3 [--i:0]">
                    <Changes log={l} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>

          <div
            role="region"
            aria-label="Admin audit trail"
            tabIndex={0}
            className={cn("surface animate-none! hidden lg:block", TABLE_SCROLL)}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Who</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target</th>
                  <th scope="col" className="amount">Before and after</th>
                </tr>
              </thead>
              <tbody className={rowsIn}>
                {visible.map((l) => (
                  <Fragment key={l.id}>
                    <tr>
                      <td className="num whitespace-nowrap text-ink/72">{formatNigeriaDateTime(l.createdAt)}</td>
                      <td>
                        <span className="block font-medium text-ink">{l.actorName || "System"}</span>
                        {l.actorPhone ? <span className="num block text-xs text-ink/65">{l.actorPhone}</span> : null}
                      </td>
                      <td className="font-semibold text-ink">{actionLabel(l.action)}</td>
                      <td className="num break-all text-ink/72">{targetOf(l)}</td>
                      <td className="amount">
                        {hasChanges(l) ? (
                          <ToggleButton open={openId === l.id} onClick={() => toggle(l.id)} controls={`d-${l.id}`} />
                        ) : (
                          <span className="text-base font-bold text-ink/72">—</span>
                        )}
                      </td>
                    </tr>
                    {openId === l.id ? (
                      <tr id={`d-${l.id}`}>
                        <td colSpan={5} className="py-3!">
                          <div className="rise [--i:0]">
                            <Changes log={l} />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-1 text-xs text-ink/65">
            {logs.length >= 100 ? "Showing the latest 100 events." : `${logs.length} events`}
          </p>
        </>
      )}
    </div>
  );
}
