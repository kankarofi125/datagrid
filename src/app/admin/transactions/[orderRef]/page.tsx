import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminReceiptActions } from "@/components/admin/AdminReceiptActions";
import { wholesalerLabel } from "@/components/admin/format";
import { Fact } from "@/components/admin/tables";
import { AdminPanel, ServiceTile } from "@/components/admin/ui";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { getAdminSession, isStaffRole } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { formatNaira } from "@/lib/money";
import { isFromBefore, LIMIT, type CheckState } from "@/lib/orders/decide";
import { ORDER_SERVICES } from "@/lib/orders/settle";
import { faceValueOf, isWaiting, valueRows } from "@/lib/receipt-text";
import { formatNigeriaDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

const VTU_SERVICES = new Set([
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
  "BETTING",
]);

function parseJson(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const LAST_ANSWER: Record<NonNullable<CheckState["last"]>, string> = {
  delivered: "Delivered, code not sent yet",
  working: "Still working on it",
  not_found: "Has no such order",
  failed: "Failed",
  no_answer: "No clear answer",
};

/** How far the platform is with an order that has no outcome yet. */
function waitingFacts(createdAt: Date, check: Partial<CheckState>) {
  const next = check.nextAt ? new Date(check.nextAt) : null;
  return [
    { label: "Last answer", value: check.last ? LAST_ANSWER[check.last] : "Not asked yet" },
    { label: "Times asked", value: check.asked ?? 0, num: true },
    { label: "Next check", value: next && next.getTime() > Date.now() ? formatNigeriaDateTime(next) : "Due now", num: true },
    isFromBefore({ createdAt })
      ? { label: "Refunded at the latest", value: "Not by itself: this order is from before automatic refunds" }
      : { label: "Refunded at the latest", value: formatNigeriaDateTime(new Date(createdAt.getTime() + LIMIT)), num: true },
  ];
}

export default async function AdminTransactionDetailPage({
  params,
}: {
  params: Promise<{ orderRef: string }>;
}) {
  const session = await getAdminSession();
  if (
    !session.isLoggedIn ||
    !session.userId ||
    !session.adminUsername ||
    !isStaffRole(session.role)
  ) {
    notFound();
  }

  const { orderRef } = await params;
  const tx = await prisma.transaction.findUnique({
    where: { orderRef },
    include: {
      provider: { select: { code: true, name: true } },
      user: { select: { name: true, phoneLocal: true, email: true } },
    },
  });
  if (!tx) notFound();

  const amount = Number(tx.amount);
  const cost = tx.cost != null ? Number(tx.cost) : null;
  const isVtuDelivered =
    tx.status === "DELIVERED" && VTU_SERVICES.has(tx.service);
  const profit = isVtuDelivered
    ? Math.round((amount - (cost ?? amount)) * 100) / 100
    : null;
  const marginPct =
    profit !== null && amount > 0
      ? Math.round((profit / amount) * 1000) / 10
      : null;

  const meta = parseJson(tx.meta);
  const providerMeta = parseJson(tx.providerMeta);
  const planName =
    typeof meta?.planName === "string" && meta.planName.trim()
      ? meta.planName.trim()
      : null;
  const wholesaler =
    typeof providerMeta?.engineProvider === "string" &&
    providerMeta.engineProvider.trim()
      ? providerMeta.engineProvider.trim().toUpperCase()
      : tx.provider?.code?.toUpperCase() || "DIRECT";

  // Failover history the routing engine stored with the order, if any.
  const attempts = (Array.isArray(providerMeta?.attempts) ? providerMeta.attempts : [])
    .filter(
      (a): a is { providerId: string; ok?: boolean; status?: string; message?: string } =>
        typeof a === "object" && a !== null && typeof a.providerId === "string"
    );

  let trail: { at: string; status: string; note?: string }[] = [];
  try {
    const parsed = JSON.parse(tx.statusTrail);
    if (Array.isArray(parsed)) trail = parsed;
  } catch {
    trail = [];
  }

  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${formatNaira(Math.abs(n))}`;
  const canDispute = VTU_SERVICES.has(tx.service) && tx.status === "DELIVERED";
  const waiting = isWaiting(tx.status) && ORDER_SERVICES.includes(tx.service);

  return (
    <div className="rise-group space-y-gutter">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Link
          href="/admin/transactions"
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-[13px] font-semibold text-ink/72 hover:text-ink lg:min-h-8"
        >
          <Icon name="arrow-left" size={16} />
          All transactions
        </Link>
        <AdminReceiptActions
          receipt={{
            orderRef: tx.orderRef,
            service: tx.service,
            status: tx.status,
            amount,
            phone: tx.phone,
            networkCode: tx.networkCode,
            meterNumber: tx.meterNumber,
            smartCardNumber: tx.smartCardNumber,
            customerName: tx.customerName,
            payerName: tx.user?.name || tx.user?.phoneLocal || null,
            token: tx.token,
            planName,
            faceValue: faceValueOf(meta),
            issuedAt: (tx.deliveredAt || tx.createdAt).toISOString(),
          }}
        />
      </div>

      <div className="surface flex min-w-0 flex-wrap items-center gap-3 px-4 py-3 lg:px-5">
        <ServiceTile service={tx.service} networkCode={tx.networkCode} />
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="num break-all text-base font-bold text-ink lg:text-xl">{tx.orderRef}</h1>
          <p className="text-[13px] text-ink/65">
            {formatServiceLabel(tx.service)}
            {planName ? ` · ${planName}` : ""} · {formatNigeriaDateTime(tx.createdAt)}
          </p>
        </div>
        <StatusBadge status={tx.status} />
      </div>

      {tx.failureReason ? (
        <div className="flex items-start gap-2 rounded-control bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          <p className="min-w-0 break-words">
            <span className="font-semibold">Failure reason: </span>
            {tx.failureReason}
          </p>
        </div>
      ) : null}

      <div className="bento grid-cols-1 items-start lg:grid-cols-12">
        <div className="min-w-0 space-y-gutter lg:col-span-8">
          <section aria-label="Amounts" className="forest-card p-5 lg:p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold text-ink/76">Customer paid</p>
                <p className="num display mt-1 break-words text-[40px] text-ink lg:text-[52px]">
                  {formatNaira(amount)}
                </p>
              </div>
              <dl className="grid w-full grid-cols-3 gap-3 border-t border-line pt-3 sm:w-auto sm:gap-7 sm:border-0 sm:pt-0">
                <div>
                  <dt className="text-xs text-ink/76">Provider cost</dt>
                  <dd className="num mt-0.5 text-sm font-semibold text-ink">
                    {cost != null ? formatNaira(cost) : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink/76">Net profit</dt>
                  <dd
                    className={cn(
                      "num mt-0.5 text-sm font-semibold",
                      profit !== null && profit > 0
                        ? "text-success-bright"
                        : profit !== null && profit < 0
                          ? "text-danger-bright"
                          : "text-ink"
                    )}
                  >
                    {profit !== null ? signed(profit) : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink/76">Margin</dt>
                  <dd className="num mt-0.5 text-sm font-semibold text-ink">
                    {marginPct !== null ? `${marginPct.toFixed(1)}%` : "—"}
                  </dd>
                </div>
              </dl>
            </div>
            {marginPct === null ? (
              <p className="mt-3 text-xs text-ink/76">
                Profit is counted only on delivered purchases.
              </p>
            ) : null}
          </section>

          <AdminPanel title="Order details">
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-3">
              <Fact label="Customer" value={tx.user?.name || tx.user?.phoneLocal || "Guest"} />
              <Fact label="Customer phone" value={tx.user?.phoneLocal || "—"} num />
              <Fact label="Recipient" value={tx.phone || tx.meterNumber || tx.smartCardNumber || "—"} num />
              <Fact label="Network or biller" value={tx.networkCode || "—"} />
              <Fact label="Package" value={planName || tx.packageCode || "—"} />
              <Fact label="Customer name" value={tx.customerName || "—"} />
              {valueRows(tx.service, amount, faceValueOf(meta)).map((row) => (
                <Fact key={row.label} label={row.label} value={formatNaira(row.naira)} num />
              ))}
              <Fact
                label="Token or PIN"
                className="col-span-2 lg:col-span-3"
                value={tx.token ? <span className="font-code break-all">{tx.token}</span> : "—"}
              />
            </dl>
          </AdminPanel>

          <AdminPanel title="Provider">
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-3">
              <Fact label="Fulfilled by" value={wholesalerLabel(wholesaler)} />
              <Fact label="Provider reference" value={<span className="break-all">{tx.providerRef || "—"}</span>} num />
              <Fact
                label="Delivered"
                value={tx.deliveredAt ? formatNigeriaDateTime(tx.deliveredAt) : "Not delivered"}
                num
              />
            </dl>
            {attempts.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <h3 className="text-[13px] font-semibold text-ink">Provider attempts</h3>
                <ol className="mt-1">
                  {attempts.map((a, index) => (
                    <li
                      key={`${a.providerId}-${index}`}
                      className="flex items-start gap-3 border-b border-line py-2.5 last:border-0 last:pb-0"
                    >
                      <span className="num w-4 shrink-0 text-xs text-ink/65">{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-ink">
                          {wholesalerLabel(a.providerId)}
                        </span>
                        {a.message ? (
                          <span className="block break-words text-xs text-ink/65">
                            {String(a.message).slice(0, 200)}
                          </span>
                        ) : null}
                      </span>
                      <StatusBadge
                        status={a.status === "pending" ? "PENDING" : a.ok ? "DELIVERED" : "FAILED"}
                        label={a.status === "pending" ? "Pending" : a.ok ? "Succeeded" : "Failed"}
                        size="xs"
                      />
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </AdminPanel>
        </div>

        <div className="min-w-0 space-y-gutter lg:col-span-4">
          {waiting ? (
            <AdminPanel title="Waiting for the provider">
              <p className="text-[13px] text-ink/72">
                Nothing to do here. The platform keeps asking the provider and ends this order by
                itself: delivered, or refunded to the customer&apos;s wallet.
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-line pt-3">
                {waitingFacts(tx.createdAt, (providerMeta?.check ?? {}) as Partial<CheckState>).map((fact) => (
                  <Fact key={fact.label} {...fact} />
                ))}
              </dl>
            </AdminPanel>
          ) : null}

          {trail.length > 0 ? (
            <AdminPanel title="Status timeline">
              <ol>
                {trail.map((step, idx) => (
                  <li key={`${step.at}-${idx}`} className="relative flex gap-3 pb-4 last:pb-0">
                    {idx < trail.length - 1 ? (
                      <span aria-hidden className="grow-y absolute bottom-0 left-[5px] top-4 w-px bg-line-strong" style={{ transformOrigin: "top" }} />
                    ) : null}
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 h-[11px] w-[11px] shrink-0 rounded-[3px] ring-4 ring-card",
                        step.status === "DELIVERED"
                          ? "bg-success"
                          : step.status === "FAILED"
                            ? "bg-danger"
                            : step.status === "PENDING" || step.status === "PROCESSING"
                              ? "bg-warning"
                              : "bg-moss"
                      )}
                    />
                    <div className="min-w-0">
                      <StatusBadge status={step.status} size="xs" />
                      {step.note ? (
                        <p className="mt-1 break-words text-[13px] text-ink/72">{step.note}</p>
                      ) : null}
                      <p className="num mt-0.5 text-xs text-ink/65">{formatNigeriaDateTime(step.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </AdminPanel>
          ) : null}

          {canDispute ? (
            <AdminPanel title="Problem with this order?">
              <p className="text-[13px] text-ink/72">
                Open a dispute with this reference to investigate it or refund the customer.
              </p>
              <ButtonLink href="/admin/disputes" variant="soft" fullWidth className="mt-3">
                Go to disputes
              </ButtonLink>
            </AdminPanel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
