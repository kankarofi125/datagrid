import { appAbsoluteUrl } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { BRAND } from "@/lib/brand-colors";
import { formatNaira } from "@/lib/money";
import { networkName } from "@/lib/phone";
import { ORDER_NO_CODE, valueRows } from "@/lib/receipt-text";
import {
  brandedEmailShell,
  amountCard,
  detailRows,
  escapeHtml,
} from "@/lib/email/templates/layout";

export type PurchaseEmailInput = {
  firstName?: string;
  amount: number;
  orderRef: string;
  service: string;
  phone?: string | null;
  planName?: string | null;
  networkCode?: string | null;
  token?: string | null;
  /** The token or pin this order should have come with never arrived. */
  noCode?: boolean;
  customerName?: string | null;
  faceValue?: number | null;
};

export function serviceLabel(service: string): string {
  const map: Record<string, string> = {
    DATA: "Data",
    AIRTIME: "Airtime",
    ELECTRICITY: "Electricity",
    CABLE: "Cable TV",
    EXAM_PIN: "Exam pin",
    BETTING: "Betting",
    IDENTITY: "Identity check",
  };
  return map[service] || service.replace(/_/g, " ");
}

export function buildPurchaseEmailSubject(input: PurchaseEmailInput): string {
  return `${serviceLabel(input.service)} delivered · ${formatNaira(input.amount, { compact: true })} · ${SITE_NAME}`;
}

export function buildPurchaseEmailHtml(input: PurchaseEmailInput): string {
  const name = (input.firstName || "there").trim() || "there";
  const receiptUrl = appAbsoluteUrl(
    `/history/${encodeURIComponent(input.orderRef)}`
  );
  const label = serviceLabel(input.service);

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:${BRAND.forest};">
      Hi ${escapeHtml(name)},
    </p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
      Your <strong style="color:${BRAND.forest};">${escapeHtml(label)}</strong> purchase was delivered successfully.
    </p>
    ${
      input.noCode
        ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${BRAND.forest};"><strong>${ORDER_NO_CODE}</strong></p>`
        : ""
    }
    ${amountCard("Amount", formatNaira(input.amount))}
    ${detailRows(
      [
        { label: "Service", value: label },
        ...(input.planName
          ? [{ label: "Plan / package", value: input.planName }]
          : []),
        ...valueRows(input.service, input.amount, input.faceValue).map((row) => ({
          label: row.label,
          value: formatNaira(row.naira),
        })),
        ...(input.networkCode
          ? [{ label: "Network", value: networkName(input.networkCode) }]
          : []),
        ...(input.phone ? [{ label: "Recipient", value: input.phone }] : []),
        ...(input.customerName
          ? [{ label: "Customer", value: input.customerName }]
          : []),
        { label: "Order ref", value: input.orderRef },
        ...(input.token
          ? [{ label: "Token / PIN", value: input.token, emphasize: true }]
          : []),
      ].filter(Boolean) as { label: string; value: string; emphasize?: boolean }[]
    )}
    <p style="margin:0;font-size:13px;line-height:1.55;color:${BRAND.muted};">
      Open your receipt anytime from Activity. Keep the order reference if you need support.
    </p>
  `;

  return brandedEmailShell({
    preheader: `${label} delivered · ${formatNaira(input.amount, { compact: true })}`,
    title: `${label} delivered`,
    status: { label: "Delivered", tone: "success" },
    bodyHtml,
    ctaLabel: "View receipt",
    ctaHref: receiptUrl,
  });
}

export function buildPurchaseEmailText(input: PurchaseEmailInput): string {
  const name = input.firstName || "there";
  const label = serviceLabel(input.service);
  return [
    `Hi ${name},`,
    "",
    `Your ${label} purchase was delivered.`,
    input.noCode ? ORDER_NO_CODE : "",
    `Amount: ${formatNaira(input.amount)}`,
    ...valueRows(input.service, input.amount, input.faceValue).map(
      (row) => `${row.label}: ${formatNaira(row.naira)}`
    ),
    input.planName ? `Plan: ${input.planName}` : "",
    input.phone ? `Recipient: ${input.phone}` : "",
    input.token ? `Token/PIN: ${input.token}` : "",
    `Order: ${input.orderRef}`,
    "",
    appAbsoluteUrl(`/history/${input.orderRef}`),
  ]
    .filter(Boolean)
    .join("\n");
}
