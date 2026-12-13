import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { MAX_WALLET_FUND_NGN, parseStrictAmount } from "@/lib/money";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import { makeOrderRef } from "@/lib/order-ref";
import { queryMonnifyPayment, verifyMonnifyWebhook } from "@/lib/payments/monnify";

/**
 * Monnify payment notification webhook.
 * Requires HMAC-SHA512 signature in production.
 * Uses authoritative API verification for non-production unsigned sandbox events,
 * and atomic DB transitions to prevent duplicate credits.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const signatureHeader =
    req.headers.get("monnify-signature") ||
    req.headers.get("x-monnify-signature") ||
    null;
  const eventData = (body.eventData || body) as Record<string, unknown>;

  const auth = verifyMonnifyWebhook({
    rawBody: raw,
    signatureHeader,
  });
  if (auth === "reject") {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Strictly allowlist collection transaction success events.
  const eventType = String(body.eventType || eventData.eventType || "")
    .trim()
    .toUpperCase();
  if (eventType !== "SUCCESSFUL_TRANSACTION") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const paymentRef = String(
    eventData.paymentReference || eventData.transactionReference || ""
  ).trim();
  if (!paymentRef || paymentRef.length > 128) {
    return NextResponse.json(
      { error: "paymentReference required" },
      { status: 400 }
    );
  }

  let verifiedAmount: number | null = null;
  let verifiedAccountNumber = "";

  if (auth === "sandbox-unsigned") {
    // Non-production unsigned sandbox event: ignore untrusted body amount & account,
    // use ONLY authoritative data fetched from Monnify's query API.
    try {
      const queried = await queryMonnifyPayment(paymentRef);
      if (!queried.paid || queried.currencyCode !== "NGN") {
        return NextResponse.json(
          { ok: true, ignored: true, reason: "not-paid" },
          { status: 200 }
        );
      }
      verifiedAmount = parseStrictAmount(queried.amount, {
        min: 1,
        max: MAX_WALLET_FUND_NGN,
      });
      verifiedAccountNumber = queried.accountNumber;
    } catch (e) {
      console.error(
        "[webhooks/monnify] sandbox confirm failed",
        e instanceof Error ? e.message : e
      );
      return NextResponse.json(
        { error: "Could not confirm payment with Monnify" },
        { status: 502 }
      );
    }
  } else {
    const paymentStatus = String(eventData.paymentStatus || "")
      .trim()
      .toUpperCase();
    if (paymentStatus && paymentStatus !== "PAID" && paymentStatus !== "OVERPAID") {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const currencyCode = String(eventData.currencyCode || "")
      .trim()
      .toUpperCase();
    if (currencyCode && currencyCode !== "NGN") {
      return NextResponse.json(
        { error: "Unsupported currency" },
        { status: 400 }
      );
    }
    const destination = (eventData.destinationAccountInformation ||
      {}) as Record<string, unknown>;
    verifiedAccountNumber = String(
      eventData.destinationAccountNumber ||
        eventData.accountNumber ||
        destination.accountNumber ||
        ""
    ).trim();
    // Strictly use amountPaid (never fall back to invoice amount).
    verifiedAmount = parseStrictAmount(eventData.amountPaid, {
      min: 1,
      max: MAX_WALLET_FUND_NGN,
    });
  }

  if (verifiedAmount === null) {
    return NextResponse.json({ error: "Invalid amountPaid" }, { status: 400 });
  }
  const creditAmount = verifiedAmount;

  const existingPre = await prisma.transaction.findFirst({
    where: {
      OR: [
        { fundingRef: paymentRef, fundingProvider: "MONNIFY" },
        { idempotencyKey: paymentRef, fundingProvider: "MONNIFY" },
      ],
      service: "WALLET_FUND",
    },
  });
  if (existingPre?.status === "DELIVERED") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const va = verifiedAccountNumber
    ? await prisma.virtualAccount.findFirst({
        where: {
          provider: "MONNIFY",
          accountNumber: verifiedAccountNumber,
          isActive: true,
        },
      })
    : null;

  const userId = existingPre?.userId || va?.userId;
  if (!userId) {
    return NextResponse.json(
      { error: "Unknown payment or virtual account" },
      { status: 404 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true },
  });
  if (!user?.isActive) {
    return NextResponse.json({ error: "User not fundable" }, { status: 400 });
  }

  const deterministicIdem = `mon_wh:${paymentRef}`;

  let result:
    | { duplicate: true }
    | { duplicate: false; orderRef: string; balance: number };
  try {
    result = await runWalletTransaction(
      async (db) => {
        const existing = await db.transaction.findFirst({
          where: {
            OR: [
              { fundingRef: paymentRef, fundingProvider: "MONNIFY" },
              { idempotencyKey: paymentRef, fundingProvider: "MONNIFY" },
              { idempotencyKey: deterministicIdem },
            ],
            service: "WALLET_FUND",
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
                  note: paymentRef,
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
            memo: "Monnify transfer",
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
            fundingProvider: "MONNIFY",
            fundingRef: paymentRef,
            deliveredAt: new Date(),
            statusTrail: JSON.stringify([
              {
                at: new Date().toISOString(),
                status: "DELIVERED",
                note: paymentRef,
              },
            ]),
          },
        });
        const balance = await creditWalletInTx(db, {
          userId,
          amount: creditAmount,
          transactionId: created.id,
          memo: "Monnify transfer",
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
    console.error("[webhooks/monnify] transaction error", e);
    return NextResponse.json(
      { error: "Could not process webhook" },
      { status: 500 }
    );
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
      method: "Monnify",
    });
  } catch (e) {
    console.error("[webhooks/monnify] email", e);
  }

  return NextResponse.json({ ok: true, orderRef: result.orderRef });
}
