import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Card } from "@/components/ui/Card";
import { StatusBadge, formatServiceLabel } from "@/components/ui/StatusBadge";
import { getAdminSession, isStaffRole } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { prisma } from "@/lib/db";
import { formatNaira } from "@/lib/money";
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

  let trail: { at: string; status: string; note?: string }[] = [];
  try {
    const parsed = JSON.parse(tx.statusTrail);
    if (Array.isArray(parsed)) trail = parsed;
  } catch {
    trail = [];
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/transactions"
          className="font-mono-num text-xs font-semibold text-green hover:underline"
        >
          ← Back to transactions
        </Link>
        <div className="flex items-center gap-2">
          <a
            href={`/api/receipts/${encodeURIComponent(tx.orderRef)}?format=html`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink/70 transition hover:border-green/35 hover:text-green"
          >
            Open HTML receipt
          </a>
          <a
            href={`/api/receipts/${encodeURIComponent(tx.orderRef)}?format=txt`}
            className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink/70 transition hover:border-green/35 hover:text-green"
          >
            Download TXT
          </a>
        </div>
      </div>

      <AdminPageHeader
        kicker="ORDER AUDIT"
        title={tx.orderRef}
        description={`${formatServiceLabel(tx.service)}${planName ? ` · ${planName}` : ""}`}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
            Customer Paid
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-ink tabular-nums">
            {formatNaira(amount)}
          </p>
          <div className="mt-2">
            <StatusBadge status={tx.status} size="xs" />
          </div>
        </Card>

        <Card className="p-4">
          <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
            Provider Cost
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-ink/80 tabular-nums">
            {cost != null ? formatNaira(cost) : "—"}
          </p>
          <p className="font-mono-num mt-2 text-[11px] text-ink/50">
            Provider: {wholesaler}
          </p>
        </Card>

        <Card className="p-4">
          <p className="font-mono-num text-[10px] uppercase tracking-wider text-ink/50">
            Your Net Spread
          </p>
          <p
            className={cn(
              "font-mono-num mt-1.5 text-2xl font-semibold tabular-nums",
              profit !== null && profit > 0
                ? "text-green"
                : profit !== null && profit < 0
                  ? "text-danger"
                  : "text-ink/50"
            )}
          >
            {profit !== null
              ? `${profit >= 0 ? "+" : ""}${formatNaira(profit)}`
              : "—"}
          </p>
          <p className="font-mono-num mt-2 text-[11px] text-ink/50">
            {marginPct !== null ? `${marginPct.toFixed(1)}% margin` : "Non-VTU / undelivered"}
          </p>
        </Card>
      </div>

      <Card className="p-4 sm:p-5">
        <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
          Fulfillment details
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <DetailRow label="Customer" value={tx.user?.name || tx.user?.phoneLocal || "Guest"} />
          <DetailRow label="Customer phone" value={tx.user?.phoneLocal || "—"} mono />
          <DetailRow label="Recipient" value={tx.phone || tx.meterNumber || tx.smartCardNumber || "—"} mono />
          <DetailRow label="Network / Biller" value={tx.networkCode || "—"} mono />
          <DetailRow label="Package" value={planName || tx.packageCode || "—"} />
          <DetailRow label="Customer name" value={tx.customerName || "—"} />
          <DetailRow label="Provider ref" value={tx.providerRef || "—"} mono />
          <DetailRow label="Token / PIN" value={tx.token || "—"} mono />
          <DetailRow label="Created" value={formatNigeriaDateTime(tx.createdAt)} mono />
          <DetailRow
            label="Delivered"
            value={tx.deliveredAt ? formatNigeriaDateTime(tx.deliveredAt) : "—"}
            mono
          />
          {tx.failureReason ? (
            <DetailRow label="Failure reason" value={tx.failureReason} />
          ) : null}
        </dl>
      </Card>

      {trail.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
            Status timeline
          </h2>
          <ol className="mt-3 space-y-2.5">
            {trail.map((step, idx) => (
              <li
                key={`${step.at}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5 text-xs last:border-0 last:pb-0"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge status={step.status} size="xs" />
                  {step.note ? <span className="text-ink/70">{step.note}</span> : null}
                </div>
                <span className="font-mono-num text-[11px] text-ink/45">
                  {formatNigeriaDateTime(step.at)}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="font-mono-num text-[10px] uppercase tracking-wider text-ink/45">
        {label}
      </dt>
      <dd className={cn("mt-0.5 break-all text-ink", mono && "font-mono-num")}>
        {value}
      </dd>
    </div>
  );
}
