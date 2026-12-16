import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { MAX_WALLET_FUND_NGN, parseStrictAmount } from "@/lib/money";
import { makeIdempotencyKey, makeOrderRef } from "@/lib/order-ref";
import { initializePaystack } from "@/lib/payments/paystack";
import { initializeFlutterwave } from "@/lib/payments/flutterwave";
import {
  ensureVirtualAccount,
  initializeMonnifyCheckout,
} from "@/lib/payments/monnify";
import {
  initializePayrantCheckout,
  payrantWebhookSecret,
} from "@/lib/payments/payrant";
import { isPaymentSimulateMode } from "@/lib/payments/simulator";
import { isGatewayEnabled } from "@/lib/settings";
import { apiAbsoluteUrl, appAbsoluteUrl } from "@/lib/domains";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const method = String(body.method || "payrant_checkout").trim().toLowerCase();
  const allowedMethods = new Set([
    "payrant",
    "payrant_checkout",
    "monnify",
    "monnify_checkout",
    "paystack",
    "flutterwave",
  ]);
  if (!allowedMethods.has(method)) {
    return privateJson({ error: "Unsupported funding method" }, { status: 400 });
  }

  const amount = parseStrictAmount(body.amount, {
    min: 100,
    max: MAX_WALLET_FUND_NGN,
  });
  if (amount === null) {
    return privateJson(
      {
        error: `Enter a valid amount between ₦100 and ₦${MAX_WALLET_FUND_NGN.toLocaleString("en-NG")}`,
      },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: { virtualAccounts: true },
  });
  if (!user || !user.isActive) {
    return privateJson({ error: "User not found" }, { status: 404 });
  }

  const simulate = isPaymentSimulateMode();

  if (method === "payrant" || method === "payrant_checkout") {
    if (!(await isGatewayEnabled("payrant", true))) {
      return privateJson(
        { error: "Payrant funding is currently disabled" },
        { status: 503 }
      );
    }

    const orderRef = makeOrderRef();
    const idem = makeIdempotencyKey("pyr");
    const callbackUrl = appAbsoluteUrl(
      `/wallet?payrantOrder=${encodeURIComponent(orderRef)}`
    );
    const whSecret = payrantWebhookSecret();
    const webhookUrl = whSecret
      ? apiAbsoluteUrl(`/webhooks/payrant?token=${encodeURIComponent(whSecret)}`)
      : apiAbsoluteUrl("/webhooks/payrant");

    try {
      const init = await initializePayrantCheckout({
        amountNaira: amount,
        email:
          user.email ||
          `${user.phoneLocal.replace(/^0/, "")}@customers.datagrid-ng.com`,
        customerName: user.name || `DG ${user.phoneLocal}`,
        orderId: orderRef,
        callbackUrl,
        webhookUrl,
      });

      await prisma.transaction.create({
        data: {
          userId: user.id,
          service: "WALLET_FUND",
          status: "PENDING",
          amount,
          idempotencyKey: idem,
          orderRef,
          fundingProvider: "PAYRANT",
          fundingRef: init.reference,
          meta: JSON.stringify({
            gateway: "PAYRANT",
            channel: "checkout",
            accountNumber: init.accountNumber,
            bankName: init.bankName,
          }),
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "PENDING",
              note: "Awaiting Payrant checkout",
            },
          ]),
        },
      });

      return privateJson({
        simulated: false,
        provider: "PAYRANT",
        authorization_url: init.checkoutUrl,
        checkout_url: init.checkoutUrl,
        reference: init.reference,
        accountNumber: init.accountNumber,
        bankName: init.bankName,
        amount: init.amount,
        orderRef,
      });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Payrant checkout failed";
      return privateJson({ error: message }, { status: 502 });
    }
  }

  if (method === "paystack") {
    if (!(await isGatewayEnabled("paystack"))) {
      return privateJson(
        { error: "Paystack funding is currently disabled" },
        { status: 503 }
      );
    }

    const orderRef = makeOrderRef();
    const idem = makeIdempotencyKey("psk");
    let init;
    try {
      init = await initializePaystack({
        amountNaira: amount,
        email: user.email || `${user.phoneLocal.replace(/^0/, "")}@datagrid.ng`,
        userId: user.id,
        callbackUrl: appAbsoluteUrl("/wallet"),
        reference: idem,
      });
    } catch (e) {
      return privateJson(
        { error: e instanceof Error ? e.message : "Paystack initialization failed" },
        { status: 502 }
      );
    }

    if (simulate && init.simulated) {
      const { balance } = await runWalletTransaction(
        async (tx) => {
          const row = await tx.transaction.create({
            data: {
              userId: user.id,
              service: "WALLET_FUND",
              status: "DELIVERED",
              amount,
              idempotencyKey: idem,
              orderRef,
              fundingProvider: "PAYSTACK",
              fundingRef: init.reference,
              deliveredAt: new Date(),
              statusTrail: JSON.stringify([
                {
                  at: new Date().toISOString(),
                  status: "DELIVERED",
                  note: "Paystack sim credit",
                },
              ]),
            },
          });
          const nextBal = await creditWalletInTx(tx, {
            userId: user.id,
            amount,
            transactionId: row.id,
            memo: "Paystack fund (sim)",
          });
          return { tx: row, balance: nextBal };
        },
        [user.id]
      );

      try {
        const { emailWalletFunded } = await import("@/lib/email/notify");
        await emailWalletFunded({
          userId: user.id,
          amount,
          orderRef,
          balance,
          method: "Paystack",
        });
      } catch (e) {
        console.error("[wallet/fund] paystack email", e);
      }
      return privateJson({
        simulated: true,
        authorization_url: init.authorization_url,
        reference: init.reference,
        balance,
        orderRef,
      });
    }

    await prisma.transaction.create({
      data: {
        userId: user.id,
        service: "WALLET_FUND",
        status: "PENDING",
        amount,
        idempotencyKey: idem,
        orderRef,
        fundingProvider: "PAYSTACK",
        fundingRef: init.reference,
        statusTrail: JSON.stringify([
          {
            at: new Date().toISOString(),
            status: "PENDING",
            note: "Awaiting payment",
          },
        ]),
      },
    });

    return privateJson({
      simulated: false,
      authorization_url: init.authorization_url,
      reference: init.reference,
      orderRef,
    });
  }

  if (method === "flutterwave") {
    // Live Flutterwave webhook verification is not yet enabled; only allow in non-prod simulation.
    if (!simulate) {
      return privateJson(
        { error: "Flutterwave funding is currently unavailable. Please use Monnify." },
        { status: 501 }
      );
    }
    if (!(await isGatewayEnabled("flutterwave", false))) {
      return privateJson(
        { error: "Flutterwave funding is currently disabled" },
        { status: 503 }
      );
    }

    const orderRef = makeOrderRef();
    const idem = makeIdempotencyKey("flw");
    const init = await initializeFlutterwave({
      amountNaira: amount,
      email: user.email || `${user.phoneLocal.replace(/^0/, "")}@datagrid.ng`,
      userId: user.id,
      phone: user.phoneLocal,
      callbackUrl: appAbsoluteUrl("/wallet"),
    });

    const { balance } = await runWalletTransaction(
      async (tx) => {
        const row = await tx.transaction.create({
          data: {
            userId: user.id,
            service: "WALLET_FUND",
            status: "DELIVERED",
            amount,
            idempotencyKey: idem,
            orderRef,
            fundingProvider: "FLUTTERWAVE",
            fundingRef: init.reference,
            deliveredAt: new Date(),
            statusTrail: JSON.stringify([
              {
                at: new Date().toISOString(),
                status: "DELIVERED",
                note: "Flutterwave sim credit",
              },
            ]),
          },
        });
        const nextBal = await creditWalletInTx(tx, {
          userId: user.id,
          amount,
          transactionId: row.id,
          memo: "Flutterwave fund (sim)",
        });
        return { balance: nextBal };
      },
      [user.id]
    );

    try {
      const { emailWalletFunded } = await import("@/lib/email/notify");
      await emailWalletFunded({
        userId: user.id,
        amount,
        orderRef,
        balance,
        method: "Flutterwave",
      });
    } catch (e) {
      console.error("[wallet/fund] flutterwave email", e);
    }
    return privateJson({
      simulated: true,
      authorization_url: init.authorization_url,
      reference: init.reference,
      balance,
      orderRef,
      provider: "FLUTTERWAVE",
    });
  }

  if (!(await isGatewayEnabled("monnify"))) {
    return privateJson(
      { error: "Monnify funding is currently disabled" },
      { status: 503 }
    );
  }

  if (method === "monnify_checkout") {
    const orderRef = makeOrderRef();
    const paymentReference = makeIdempotencyKey("mny");
    const callbackUrl = appAbsoluteUrl(
      `/wallet?monnifyRef=${encodeURIComponent(paymentReference)}`
    );
    try {
      const init = await initializeMonnifyCheckout({
        amountNaira: amount,
        email: user.email || `${user.phoneLocal.replace(/^0/, "")}@datagrid.ng`,
        name: user.name || `DG ${user.phoneLocal}`,
        userId: user.id,
        paymentReference,
        callbackUrl,
      });

      await prisma.transaction.create({
        data: {
          userId: user.id,
          service: "WALLET_FUND",
          status: "PENDING",
          amount,
          idempotencyKey: paymentReference,
          orderRef,
          fundingProvider: "MONNIFY",
          fundingRef: init.reference,
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "PENDING",
              note: "Awaiting Monnify checkout",
            },
          ]),
        },
      });

      return privateJson({
        simulated: false,
        authorization_url: init.checkoutUrl,
        reference: init.reference,
        orderRef,
        provider: "MONNIFY",
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Monnify checkout failed";
      return privateJson({ error: message }, { status: 502 });
    }
  }

  // Monnify reserved virtual account (sandbox or live)
  const existing = user.virtualAccounts.find(
    (v) => v.provider === "MONNIFY" && v.isActive
  );
  let vaData;
  try {
    vaData = await ensureVirtualAccount({
      userId: user.id,
      accountName: user.name || `DG ${user.phoneLocal}`,
      email: user.email || undefined,
      existing: existing
        ? {
            accountNumber: existing.accountNumber,
            bankName: existing.bankName,
            accountName: existing.accountName,
            providerRef: existing.providerRef,
          }
        : null,
    });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "Monnify virtual account failed";
    return privateJson({ error: message }, { status: 502 });
  }

  let va = existing;
  if (!va) {
    va = await prisma.virtualAccount.upsert({
      where: {
        provider_accountNumber: {
          provider: "MONNIFY",
          accountNumber: vaData.accountNumber,
        },
      },
      update: { isActive: true },
      create: {
        userId: user.id,
        provider: "MONNIFY",
        accountNumber: vaData.accountNumber,
        bankName: vaData.bankName,
        accountName: vaData.accountName,
        providerRef: vaData.providerRef || undefined,
      },
    });
  }

  return privateJson({
    virtualAccount: {
      accountNumber: va.accountNumber,
      bankName: va.bankName,
      accountName: va.accountName,
    },
    amount,
  });
}
