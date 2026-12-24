import "server-only";

import { prisma } from "@/lib/db";
import { isBrevoConfigured, sendBrevoEmail } from "@/lib/email/brevo";
import {
  buildFundEmailHtml,
  buildFundEmailSubject,
  buildFundEmailText,
} from "@/lib/email/templates/fund";
import {
  buildPurchaseEmailHtml,
  buildPurchaseEmailSubject,
  buildPurchaseEmailText,
} from "@/lib/email/templates/purchase";
import {
  buildRefundEmailHtml,
  buildRefundEmailSubject,
  buildRefundEmailText,
} from "@/lib/email/templates/refund";

/**
 * Branded transactional emails via Brevo.
 * Safe to await — never throws. Skips if no email / Brevo not configured.
 */

async function userEmail(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true },
  });
}

type Sent = { sent: boolean; reason?: string };

async function emailCustomer(
  kind: "fund" | "purchase" | "refund",
  opts: { userId: string; orderRef: string },
  write: (firstName?: string) => { subject: string; html: string; text: string }
): Promise<Sent> {
  try {
    if (!isBrevoConfigured()) {
      console.warn(`[email/notify] ${kind} skipped: Brevo not configured`);
      return { sent: false, reason: "brevo_not_configured" };
    }
    const user = await userEmail(opts.userId);
    if (!user?.email) {
      console.warn(`[email/notify] ${kind} skipped: user has no email`, opts.userId);
      return { sent: false, reason: "no_email" };
    }

    const firstName = user.name?.split(" ")[0];
    const result = await sendBrevoEmail({
      to: { email: user.email, name: firstName },
      ...write(firstName),
    });

    if (!result.ok) {
      console.error(`[email/notify] ${kind} failed`, result.error);
      return { sent: false, reason: result.error };
    }
    console.info(`[email/notify] ${kind} sent`, {
      to: user.email,
      orderRef: opts.orderRef,
    });
    return { sent: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "error";
    console.error(`[email/notify] ${kind} error`, reason);
    return { sent: false, reason };
  }
}

export async function emailWalletFunded(opts: {
  userId: string;
  amount: number;
  orderRef: string;
  balance?: number;
  method?: string;
}): Promise<Sent> {
  return emailCustomer("fund", opts, (firstName) => {
    const payload = {
      firstName,
      amount: opts.amount,
      orderRef: opts.orderRef,
      balance: opts.balance,
      method: opts.method,
    };
    return {
      subject: buildFundEmailSubject(opts.amount),
      html: buildFundEmailHtml(payload),
      text: buildFundEmailText(payload),
    };
  });
}

export async function emailPurchaseDelivered(opts: {
  userId: string;
  amount: number;
  orderRef: string;
  service: string;
  phone?: string | null;
  planName?: string | null;
  networkCode?: string | null;
  token?: string | null;
  noCode?: boolean;
  customerName?: string | null;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
}): Promise<Sent> {
  return emailCustomer("purchase", opts, (firstName) => {
    const payload = {
      firstName,
      amount: opts.amount,
      orderRef: opts.orderRef,
      service: opts.service,
      phone: opts.phone,
      planName: opts.planName,
      networkCode: opts.networkCode,
      token: opts.token,
      noCode: opts.noCode,
      customerName: opts.customerName,
      faceValue: opts.faceValue,
    };
    return {
      subject: buildPurchaseEmailSubject(payload),
      html: buildPurchaseEmailHtml(payload),
      text: buildPurchaseEmailText(payload),
    };
  });
}

/** For an order that ended after the customer had left the screen. */
export async function emailOrderRefunded(opts: {
  userId: string;
  amount: number;
  orderRef: string;
  service: string;
  recipient?: string | null;
  planName?: string | null;
  reason: string;
  balance?: number | null;
}): Promise<Sent> {
  return emailCustomer("refund", opts, (firstName) => {
    const payload = {
      firstName,
      amount: opts.amount,
      orderRef: opts.orderRef,
      service: opts.service,
      recipient: opts.recipient,
      planName: opts.planName,
      reason: opts.reason,
      balance: opts.balance,
    };
    return {
      subject: buildRefundEmailSubject(payload),
      html: buildRefundEmailHtml(payload),
      text: buildRefundEmailText(payload),
    };
  });
}
