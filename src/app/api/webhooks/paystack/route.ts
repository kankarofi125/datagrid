import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MAX_WALLET_FUND_NGN, parseStrictAmount } from "@/lib/money";
import { verifyPaystackSignature } from "@/lib/payments/paystack";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import { makeOrderRef } from "@/lib/order-ref";

export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");
  if (!(await verifyPaystackSignature(raw, signature))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      currency?: string;
      amount?: number;
      metadata?: { userId?: string };
    };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (event.event !== "charge.success") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const data = event.data || {};
  const reference = String(data.reference || "").trim();
  const status = String(data.status || "").toLowerCase();
  const currency = String(data.currency || "").toUpperCase();
  const settledNaira = parseStrictAmount(Number(data.amount || 0) / 100, {
    min: 1,
    max: MAX_WALLET_FUND_NGN,
  });
  const metadataUserId =
    typeof data.metadata?.userId === "string"
      ? data.metadata.userId.trim()
      : undefined;

  if (!reference || reference.length > 128 || settledNaira === null) {
    return NextResponse.json({ error: "Malformed event" }, { status: 400 });
  }
  if (status && status !== "success") {
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (currency !== "NGN") {
    return NextResponse.json(
      { error: "Unsupported currency" },
      { status: 400 }
    );
  }

  const existingPre = await prisma.transaction.findFirst({
    where: { fundingRef: reference, fundingProvider: "PAYSTACK" },
  });
  if (existingPre?.status === "DELIVERED") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  // Prefer the DB-recorded owner when a pending row exists; reject user mismatch.
  const userId = existingPre?.userId || metadataUserId;
  if (!userId) {
    return NextResponse.json({ error: "Malformed event" }, { status: 400 });
  }
  if (existingPre?.userId && metadataUserId && existingPre.userId !== metadataUserId) {
    console.error("[webhooks/paystack] userId mismatch for ref", reference);
    return NextResponse.json({ error: "Metadata mismatch" }, { status: 400 });
  }

  // Never credit more than Paystack actually settled.
  const creditAmount = settledNaira;
  if (
    existingPre &&
    Math.abs(settledNaira - Number(existingPre.amount)) > 0.01
  ) {
    console.warn("[webhooks/paystack] settled amount differs from pending row", {
      reference,
      pending: Number(existingPre.amount),
      settled: settledNaira,
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!user?.isActive) {
    return NextResponse.json({ error: "User not fundable" }, { status: 400 });
  }

  const deterministicIdem = `psk_wh:${reference}`;

  let result:
    | { duplicate: true }
    | { duplicate: false; orderRef: string; balance: number };
  try {
    result = await runWalletTransaction(
      async (db) => {
        const existing = await db.transaction.findFirst({
          where: {
            OR: [
              { fundingRef: reference, fundingProvider: "PAYSTACK" },
              { idempotencyKey: deterministicIdem },
            ],
          },
        });

        if (existing) {
          if (existing.status === "DELIVERED") {
            return { duplicate: true as const };
          }
          const claimed = await db.transaction.updateMany({
            where: {
              id: existing.id,
              status: { in: ["PENDING", "PROCESSING"] },
            },
            data: {
              status: "DELIVERED",
              amount: creditAmount,
              deliveredAt: new Date(),
              statusTrail: JSON.stringify([
                {
                  at: new Date().toISOString(),
                  status: "DELIVERED",
                  note: reference,
                },
              ]),
            },
          });
          if (claimed.count !== 1) {
            return { duplicate: true as const };
          }
          const balance = await creditWalletInTx(db, {
            userId,
            amount: creditAmount,
            transactionId: existing.id,
            memo: "Paystack webhook",
          });
          return {
            duplicate: false as const,
            orderRef: existing.orderRef,
            balance,
          };
        }

        const orderRef = makeOrderRef();
        const created = await db.transaction.create({
          data: {
            userId,
            service: "WALLET_FUND",
            status: "DELIVERED",
            amount: creditAmount,
            idempotencyKey: deterministicIdem,
            orderRef,
            fundingProvider: "PAYSTACK",
            fundingRef: reference,
            deliveredAt: new Date(),
            statusTrail: JSON.stringify([
              {
                at: new Date().toISOString(),
                status: "DELIVERED",
                note: reference,
              },
            ]),
          },
        });
        const balance = await creditWalletInTx(db, {
          userId,
          amount: creditAmount,
          transactionId: created.id,
          memo: "Paystack webhook",
        });
        return { duplicate: false as const, orderRef, balance };
      },
      [userId]
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    console.error("[webhooks/paystack] transaction error", e);
    return NextResponse.json({ error: "Could not process webhook" }, { status: 500 });
  }

  if (result.duplicate) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    const { emailWalletFunded } = await import("@/lib/email/notify");
    await emailWalletFunded({
      userId,
      amount: creditAmount,
      orderRef: result.orderRef,
      balance: result.balance,
      method: "Paystack",
    });
  } catch (e) {
    console.error("[webhooks/paystack] email", e);
  }

  return NextResponse.json({ ok: true, orderRef: result.orderRef });
}
