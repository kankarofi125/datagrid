import { appAbsoluteUrl } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { BRAND } from "@/lib/brand-colors";
import { formatNaira } from "@/lib/money";
import { amountCard, brandedEmailShell, detailRows, escapeHtml } from "@/lib/email/templates/layout";
import { serviceLabel } from "@/lib/email/templates/purchase";

export type RefundEmailInput = {
  firstName?: string;
  amount: number;
  orderRef: string;
  service: string;
  recipient?: string | null;
  planName?: string | null;
  /** Why the order did not go through, as a full sentence. */
  reason: string;
  balance?: number | null;
};

export function buildRefundEmailSubject(input: RefundEmailInput): string {
  return `${formatNaira(input.amount, { compact: true })} returned to your wallet · ${SITE_NAME}`;
}

export function buildRefundEmailHtml(input: RefundEmailInput): string {
  const name = (input.firstName || "there").trim() || "there";
  const label = serviceLabel(input.service);
  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:${BRAND.forest};">
      Hi ${escapeHtml(name)},
    </p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
      ${escapeHtml(input.reason)} The full amount is back in your ${SITE_NAME} wallet, ready to use.
    </p>
    ${amountCard("Amount refunded", formatNaira(input.amount))}
    ${detailRows([
      { label: "Service", value: label },
      ...(input.planName ? [{ label: "Plan / package", value: input.planName }] : []),
      ...(input.recipient ? [{ label: "Recipient", value: input.recipient }] : []),
      ...(input.balance != null ? [{ label: "New balance", value: formatNaira(input.balance) }] : []),
      { label: "Order ref", value: input.orderRef },
    ])}
    <p style="margin:0;font-size:13px;line-height:1.55;color:${BRAND.muted};">
      You don't need to do anything. If the order still arrives later, tell support with the order reference.
    </p>
  `;
  return brandedEmailShell({
    preheader: `${label} order refunded · ${formatNaira(input.amount, { compact: true })}`,
    title: "Your money is back",
    status: { label: "Refunded", tone: "neutral" },
    bodyHtml,
    ctaLabel: "View receipt",
    ctaHref: appAbsoluteUrl(`/history/${encodeURIComponent(input.orderRef)}`),
  });
}

export function buildRefundEmailText(input: RefundEmailInput): string {
  return [
    `Hi ${input.firstName || "there"},`,
    "",
    `${input.reason} The full amount is back in your ${SITE_NAME} wallet.`,
    `Amount refunded: ${formatNaira(input.amount)}`,
    `Service: ${serviceLabel(input.service)}`,
    input.planName ? `Plan: ${input.planName}` : "",
    input.recipient ? `Recipient: ${input.recipient}` : "",
    input.balance != null ? `New balance: ${formatNaira(input.balance)}` : "",
    `Order: ${input.orderRef}`,
    "",
    appAbsoluteUrl(`/history/${input.orderRef}`),
  ]
    .filter(Boolean)
    .join("\n");
}
