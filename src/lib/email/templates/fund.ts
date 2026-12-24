import { appAbsoluteUrl } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { BRAND } from "@/lib/brand-colors";
import { formatNaira } from "@/lib/money";
import {
  brandedEmailShell,
  amountCard,
  detailRows,
  escapeHtml,
} from "@/lib/email/templates/layout";

export type FundEmailInput = {
  firstName?: string;
  amount: number;
  orderRef: string;
  balance?: number;
  method?: string;
};

export function buildFundEmailSubject(amount: number): string {
  return `Wallet funded · ${formatNaira(amount, { compact: true })} · ${SITE_NAME}`;
}

export function buildFundEmailHtml(input: FundEmailInput): string {
  const name = (input.firstName || "there").trim() || "there";
  const walletUrl = appAbsoluteUrl("/wallet");

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:${BRAND.forest};">
      Hi ${escapeHtml(name)},
    </p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
      Your ${SITE_NAME} wallet was funded successfully. Funds are available for data, airtime, bills, and more.
    </p>
    ${amountCard("Amount credited", formatNaira(input.amount))}
    ${detailRows([
      ...(input.balance != null
        ? [{ label: "New balance", value: formatNaira(input.balance) }]
        : []),
      ...(input.method
        ? [{ label: "Method", value: input.method }]
        : []),
      { label: "Reference", value: input.orderRef },
    ])}
    <p style="margin:0;font-size:13px;line-height:1.55;color:${BRAND.muted};">
      Keep this reference for your records. If you did not initiate this funding, contact support immediately.
    </p>
  `;

  return brandedEmailShell({
    preheader: `${formatNaira(input.amount, { compact: true })} added to your wallet`,
    title: "Funds received",
    status: { label: "Credited", tone: "success" },
    bodyHtml,
    ctaLabel: "Open wallet",
    ctaHref: walletUrl,
  });
}

export function buildFundEmailText(input: FundEmailInput): string {
  const name = input.firstName || "there";
  return [
    `Hi ${name},`,
    "",
    `Your ${SITE_NAME} wallet was funded with ${formatNaira(input.amount)}.`,
    input.balance != null ? `New balance: ${formatNaira(input.balance)}.` : "",
    input.method ? `Method: ${input.method}.` : "",
    `Reference: ${input.orderRef}`,
    "",
    appAbsoluteUrl("/wallet"),
  ]
    .filter(Boolean)
    .join("\n");
}
