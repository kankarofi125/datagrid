import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { CacheKeys, CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import {
  createPayrantVirtualAccount,
  makePayrantAccountReference,
  payrantConfigured,
} from "@/lib/payments/payrant";
import { isPaymentSimulateMode } from "@/lib/payments/simulator";
import { checkRateLimit } from "@/lib/rate-limit";
import { isGatewayEnabled } from "@/lib/settings";
import { ROOT_DOMAIN } from "@/lib/domains";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNSAFE_NAME_CHARS = /[\u0000-\u001f\u007f"<>\\,;\r\n]/;

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phoneLocal: true,
      kycTier: true,
      kycStatus: true,
      virtualAccounts: {
        where: { provider: "PAYRANT", isActive: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!user) {
    return privateJson({ error: "User not found" }, { status: 404 });
  }

  const va = user.virtualAccounts[0] ?? null;
  const enabled =
    (await isGatewayEnabled("payrant", true)) &&
    (payrantConfigured() || isPaymentSimulateMode());

  return privateJson({
    enabled,
    name: user.name,
    email: user.email,
    kycTier: user.kycTier,
    kycStatus: user.kycStatus,
    virtualAccount: va
      ? {
          accountNumber: va.accountNumber,
          bankName: va.bankName,
          accountName: va.accountName,
          provider: va.provider,
          createdAt: va.createdAt.toISOString(),
        }
      : null,
  });
}

/**
 * Activate a permanent Payrant dedicated virtual bank account (PalmPay NUBAN)
 * bound to the customer's full name using their 11-digit NIN (or BVN).
 *
 * Privacy: The 11-digit NIN/BVN is sent directly to Payrant over HTTPS and is
 * never logged or persisted in plaintext (only last-4 masked metadata is kept).
 */
export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`va:create:${session.userId}`, {
    limit: 5,
    windowSec: 15 * 60,
  });
  if (!rl.allowed) {
    return privateJson(
      {
        error: `Too many activation attempts. Please wait ${rl.retryAfterSec}s and try again.`,
      },
      { status: 429 }
    );
  }

  if (!(await isGatewayEnabled("payrant", true))) {
    return privateJson(
      { error: "Dedicated virtual accounts are temporarily disabled." },
      { status: 503 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phoneLocal: true,
      isActive: true,
      kycTier: true,
      kycStatus: true,
      virtualAccounts: {
        where: { provider: "PAYRANT", isActive: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  if (!user || !user.isActive) {
    return privateJson({ error: "Account not active." }, { status: 404 });
  }

  // Idempotent: return existing permanent dedicated account without re-calling Payrant.
  const existing = user.virtualAccounts[0];
  if (existing) {
    return privateJson({
      ok: true,
      alreadyExists: true,
      virtualAccount: {
        accountNumber: existing.accountNumber,
        bankName: existing.bankName,
        accountName: existing.accountName,
        provider: existing.provider,
        createdAt: existing.createdAt.toISOString(),
      },
    });
  }

  const body = await req.json().catch(() => ({}));
  const rawDocType = String(body.documentType || "nin").trim().toLowerCase();
  const documentType: "nin" | "bvn" = rawDocType === "bvn" ? "bvn" : "nin";
  const documentNumber = String(
    body.documentNumber ?? body.nin ?? body.bvn ?? ""
  ).replace(/\D/g, "");

  if (!/^\d{11}$/.test(documentNumber)) {
    return privateJson(
      {
        error: `Enter a valid 11-digit ${documentType.toUpperCase()} number.`,
      },
      { status: 400 }
    );
  }

  const inputName = String(body.fullName ?? body.name ?? user.name ?? "").trim();
  if (inputName.length < 2 || inputName.length > 70) {
    return privateJson(
      { error: "Enter your full name (2–70 characters) to bind to your bank account." },
      { status: 400 }
    );
  }
  if (UNSAFE_NAME_CHARS.test(inputName)) {
    return privateJson(
      { error: "Full name contains unsupported characters." },
      { status: 400 }
    );
  }

  // Always prefer verified user.email if set; otherwise accept supplied email or deterministic fallback.
  const inputEmail = String(body.email ?? "").trim().toLowerCase();
  const effectiveEmail =
    user.email?.trim().toLowerCase() ||
    (EMAIL_PATTERN.test(inputEmail) ? inputEmail : "") ||
    `${user.phoneLocal.replace(/^0/, "")}@customers.${ROOT_DOMAIN}`;

  if (inputEmail && !user.email && !EMAIL_PATTERN.test(inputEmail)) {
    return privateJson(
      { error: "Enter a valid email address." },
      { status: 400 }
    );
  }

  const accountReference = makePayrantAccountReference(user.id);

  const vaLabel = `DataGrid - ${inputName}`.slice(0, 48);

  let created;
  try {
    created = await createPayrantVirtualAccount({
      userId: user.id,
      documentType,
      documentNumber,
      customerName: inputName,
      virtualAccountName: vaLabel,
      email: effectiveEmail,
      accountReference,
    });
  } catch (e) {
    const rawMsg =
      e instanceof Error ? e.message : "Could not generate dedicated bank account";
    return privateJson({ error: rawMsg.slice(0, 220) }, { status: 502 });
  }

  const maskedDoc = `*******${documentNumber.slice(-4)}`;

  const va = await prisma.$transaction(async (tx) => {
    const saved = await tx.virtualAccount.upsert({
      where: {
        provider_accountNumber: {
          provider: "PAYRANT",
          accountNumber: created.accountNumber,
        },
      },
      update: {
        userId: user.id,
        bankName: created.bankName,
        accountName: created.accountName,
        providerRef: created.providerRef,
        isActive: true,
        meta: JSON.stringify({
          identityType: created.identityType || `personal_${documentType}`,
          simulated: created.simulated,
        }),
      },
      create: {
        userId: user.id,
        provider: "PAYRANT",
        accountNumber: created.accountNumber,
        bankName: created.bankName,
        accountName: created.accountName,
        providerRef: created.providerRef,
        isActive: true,
        meta: JSON.stringify({
          identityType: created.identityType || `personal_${documentType}`,
          simulated: created.simulated,
        }),
      },
    });

    await tx.kycDocument.create({
      data: {
        userId: user.id,
        tier: "T1",
        docType: documentType.toUpperCase(),
        payload: JSON.stringify({
          masked: maskedDoc,
          provider: "PAYRANT",
          accountNumber: created.accountNumber,
          boundName: created.accountName,
        }),
        status: "APPROVED",
        reviewNote: "Verified via Payrant Dedicated Account creation",
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: {
        ...(!user.name ? { name: inputName } : {}),
        ...(user.kycTier === "T0" ? { kycTier: "T1" } : {}),
        kycStatus: "APPROVED",
      },
    });

    return saved;
  });

  await invalidate([
    CacheKeys.wallet(user.id),
    CacheKeys.userProfile(user.id),
    CacheKeys.dashboard(user.id),
    CacheKeys.appShell(user.id),
  ]).catch(() => {});
  await invalidate([CacheTags.wallet(user.id), CacheTags.admin], true).catch(
    () => {}
  );
  revalidatePath("/settings");
  revalidatePath("/wallet");

  return privateJson({
    ok: true,
    virtualAccount: {
      accountNumber: va.accountNumber,
      bankName: va.bankName,
      accountName: va.accountName,
      provider: va.provider,
      createdAt: va.createdAt.toISOString(),
    },
  });
}
