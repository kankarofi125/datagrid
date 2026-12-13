import { randomBytes, randomInt } from "crypto";
import { makeOrderRef } from "@/lib/order-ref";

/**
 * Payment simulation (wallet test credits without Paystack/Monnify live keys).
 *
 * Security:
 * - Permanently disabled in NODE_ENV === "production" so live deployments can
 *   never silently mint free wallet balances.
 * - External webhooks always require valid signatures.
 */
export function isPaymentSimulateMode() {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  const mode = (process.env.PAYMENT_MODE || "").trim().toLowerCase();
  if (mode === "simulate" || mode === "sim") return true;
  if (mode === "live" || mode === "production") return false;
  return !process.env.PAYSTACK_SECRET_KEY?.trim();
}

/** Paystack-style initialize (simulated, non-production only). */
export async function simulatePaystackInit(opts: {
  amount: number;
  email: string;
  userId: string;
  callbackUrl: string;
}) {
  if (!isPaymentSimulateMode()) {
    throw new Error("Payment simulation is not enabled");
  }
  const suffix = randomBytes(6).toString("hex");
  const reference = `PSK_SIM_${Date.now()}_${suffix}`;
  return {
    provider: "PAYSTACK" as const,
    reference,
    authorization_url: `${opts.callbackUrl}?simulate=paystack&ref=${reference}&amount=${opts.amount}&userId=${opts.userId}`,
    access_code: reference,
    simulated: true as const,
  };
}

/** Monnify reserved virtual account (simulated, non-production only). */
export function simulateMonnifyAccount(opts: {
  userId: string;
  accountName: string;
}) {
  if (!isPaymentSimulateMode()) {
    throw new Error("Payment simulation is not enabled");
  }
  const accountNumber = `8${randomInt(100_000_000, 999_999_999)}`;
  return {
    provider: "MONNIFY" as const,
    accountNumber,
    bankName: "Moniepoint MFB (sim)",
    accountName: opts.accountName || "DATAGRID USER",
    providerRef: `MON_${opts.userId.slice(0, 8)}_${makeOrderRef().slice(-8)}`,
    simulated: true as const,
  };
}
