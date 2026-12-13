import { randomBytes } from "crypto";
import { isPaymentSimulateMode } from "./simulator";
import { makeIdempotencyKey } from "@/lib/order-ref";

export async function initializeFlutterwave(opts: {
  amountNaira: number;
  email: string;
  userId: string;
  phone: string;
  callbackUrl: string;
}) {
  if (isPaymentSimulateMode()) {
    const reference = `FLW_SIM_${Date.now()}_${randomBytes(6).toString("hex")}`;
    return {
      provider: "FLUTTERWAVE" as const,
      reference,
      authorization_url: `${opts.callbackUrl}?simulate=flutterwave&ref=${reference}&amount=${opts.amountNaira}&userId=${opts.userId}`,
      simulated: true as const,
    };
  }

  const secret = process.env.FLUTTERWAVE_SECRET_KEY?.trim();
  if (!secret) {
    throw new Error("FLUTTERWAVE_SECRET_KEY is not configured");
  }

  const res = await fetch("https://api.flutterwave.com/v3/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref: makeIdempotencyKey("flw"),
      amount: opts.amountNaira,
      currency: "NGN",
      redirect_url: opts.callbackUrl,
      customer: { email: opts.email, phonenumber: opts.phone },
      meta: { userId: opts.userId },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (data.status !== "success") {
    throw new Error(data.message || "Flutterwave init failed");
  }
  return {
    provider: "FLUTTERWAVE" as const,
    reference: data.data.tx_ref as string,
    authorization_url: data.data.link as string,
    simulated: false as const,
  };
}
