import { createHash, createHmac, randomInt, timingSafeEqual } from "crypto";
import { isPaymentSimulateMode } from "./simulator";

export function payrantBaseUrl(): string {
  const explicit = process.env.PAYRANT_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  return "https://api-core.payrant.com";
}

export function payrantApiKey(): string {
  return (
    process.env.PAYRANT_API_KEY?.trim() ||
    process.env.PAYRANT_SECRET_KEY?.trim() ||
    ""
  );
}

export function payrantWebhookSecret(): string {
  return process.env.PAYRANT_WEBHOOK_SECRET?.trim() || "";
}

export function payrantConfigured(): boolean {
  return Boolean(payrantApiKey());
}

/**
 * Default "net" credits Payrant's net_amount (after Payrant's collection fee)
 * so the platform never absorbs deposit fees unless PAYRANT_CREDIT_MODE=gross.
 */
export function payrantCreditMode(): "net" | "gross" {
  const mode = (process.env.PAYRANT_CREDIT_MODE || "net").trim().toLowerCase();
  return mode === "gross" ? "gross" : "net";
}

function digestEqual(expected: string, provided: string): boolean {
  const a = createHash("sha256")
    .update(expected.trim().toLowerCase())
    .digest();
  const b = createHash("sha256")
    .update(provided.trim().toLowerCase())
    .digest();
  return timingSafeEqual(a, b);
}

function parseJsonSafe(rawText: string): Record<string, unknown> {
  const trimmed = rawText.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { data: parsed };
  } catch {
    return { message: trimmed.slice(0, 240) };
  }
}

async function payrantFetch(
  path: string,
  opts: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const key = payrantApiKey();
  if (!key) {
    throw new Error("Payrant API key is not configured");
  }
  const url = `${payrantBaseUrl()}/${path.replace(/^\/+/, "")}`;
  const res = await fetch(url, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
  });
  const text = await res.text();
  const data = parseJsonSafe(text);
  return { ok: res.ok, status: res.status, data };
}

export type PayrantVirtualAccountResult = {
  provider: "PAYRANT";
  accountNumber: string;
  bankName: string;
  accountName: string;
  providerRef: string;
  identityType?: string;
  simulated: boolean;
};

/**
 * Build a deterministic, Payrant-safe unique reference for a user's dedicated account.
 */
export function makePayrantAccountReference(userId: string): string {
  const hash = createHash("sha256")
    // Input and "dg_" prefix deliberately unchanged: webhooks match the stored accountReference, so a new value would orphan linked accounts.
    .update(`datagrid-payrant-va:${userId}`)
    .digest("hex")
    .slice(0, 14);
  return `dg_${hash}`;
}

/**
 * Create a permanent dedicated PalmPay virtual account bound to a user's name
 * via Payrant `POST /palmpay/`.
 *
 * Security: `documentNumber` (11-digit NIN or BVN) is transmitted only over TLS
 * to Payrant and is never logged or persisted in plaintext.
 */
export async function createPayrantVirtualAccount(opts: {
  userId: string;
  documentType: "nin" | "bvn";
  documentNumber: string;
  customerName: string;
  virtualAccountName?: string;
  email: string;
  accountReference?: string;
}): Promise<PayrantVirtualAccountResult> {
  const cleanName = opts.customerName.trim().replace(/\s+/g, " ").slice(0, 80);
  const vaName = (opts.virtualAccountName || cleanName)
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80);
  const accountReference =
    opts.accountReference || makePayrantAccountReference(opts.userId);

  if (!payrantConfigured()) {
    if (isPaymentSimulateMode()) {
      const accountNumber = `66${randomInt(10_000_000, 99_999_999)}`;
      return {
        provider: "PAYRANT",
        accountNumber,
        bankName: "PalmPay (Sim)",
        accountName: `${vaName}(Payrant)`,
        providerRef: accountReference,
        identityType: `personal_${opts.documentType}`,
        simulated: true,
      };
    }
    throw new Error("Payrant is not configured");
  }

  const { ok, status, data } = await payrantFetch("/palmpay/", {
    method: "POST",
    body: {
      documentType: opts.documentType,
      documentNumber: opts.documentNumber,
      virtualAccountName: vaName,
      customerName: cleanName,
      email: opts.email.trim().toLowerCase(),
      accountReference,
    },
  });

  // Payrant returns fields at root OR nested under `data`
  const payload =
    data.data && typeof data.data === "object" && !Array.isArray(data.data)
      ? (data.data as Record<string, unknown>)
      : data;

  const accountNumber = String(
    payload.virtualAccountNo ??
      payload.account_no ??
      payload.account_number ??
      payload.accountNumber ??
      ""
  )
    .replace(/\D/g, "")
    .trim();

  const returnedStatus = String(
    payload.status ?? data.status ?? ""
  )
    .trim()
    .toLowerCase();

  if (
    !ok ||
    !accountNumber ||
    returnedStatus === "error" ||
    returnedStatus === "failed" ||
    data.status === false
  ) {
    const rawMsg = String(
      data.message ??
        payload.message ??
        data.error ??
        `Payrant virtual account creation failed (HTTP ${status})`
    ).trim();
    throw new Error(rawMsg || "Could not create dedicated Payrant account");
  }

  const accountName =
    String(
      payload.virtualAccountName ??
        payload.account_name ??
        payload.customerName ??
        `${vaName}(Payrant)`
    ).trim() || `${vaName}(Payrant)`;

  const bankName = String(
    payload.bank_name ?? payload.bankName ?? "PalmPay"
  ).trim() || "PalmPay";

  const providerRef = String(
    payload.accountReference ?? payload.account_reference ?? accountReference
  ).trim();

  return {
    provider: "PAYRANT",
    accountNumber,
    bankName,
    accountName,
    providerRef,
    identityType:
      typeof payload.identityType === "string"
        ? payload.identityType
        : undefined,
    simulated: false,
  };
}

export type PayrantCheckoutInit = {
  provider: "PAYRANT";
  reference: string;
  checkoutUrl: string;
  accountNumber: string | null;
  bankName: string;
  amount: number;
  simulated: boolean;
};

/**
 * Initialize a one-time Payrant checkout transaction (card, USSD, or one-time
 * PalmPay transfer) — requires NO customer NIN/BVN.
 */
export async function initializePayrantCheckout(opts: {
  amountNaira: number;
  email: string;
  customerName: string;
  orderId: string;
  callbackUrl: string;
  webhookUrl: string;
}): Promise<PayrantCheckoutInit> {
  if (!payrantConfigured()) {
    throw new Error("Payrant is not configured");
  }

  const { ok, status, data } = await payrantFetch(
    "/transaction/api.php?action=initialize",
    {
      method: "POST",
      body: {
        email: opts.email.trim().toLowerCase(),
        amount: opts.amountNaira,
        callback_url: opts.callbackUrl,
        webhook_url: opts.webhookUrl,
        metadata: {
          order_id: opts.orderId,
          customer_name: opts.customerName,
        },
      },
    }
  );

  const inner =
    data.data && typeof data.data === "object" && !Array.isArray(data.data)
      ? (data.data as Record<string, unknown>)
      : data;

  const isSuccess =
    ok &&
    (data.status === true ||
      String(data.status ?? "").toLowerCase() === "success" ||
      String(data.status ?? "").toLowerCase() === "true");

  const reference = String(inner.reference ?? "").trim();
  const checkoutUrl = String(
    inner.checkout_url ?? inner.authorization_url ?? ""
  ).trim();
  const accountNumber =
    String(inner.account_number ?? "").replace(/\D/g, "").trim() || null;
  const bankName = String(inner.bank_name ?? "PalmPay").trim() || "PalmPay";

  if (!isSuccess || (!checkoutUrl && !accountNumber) || !reference) {
    const msg = String(
      data.message ?? inner.message ?? `Payrant checkout failed (HTTP ${status})`
    ).trim();
    throw new Error(msg || "Payrant checkout initialization failed");
  }

  return {
    provider: "PAYRANT",
    reference,
    checkoutUrl,
    accountNumber,
    bankName,
    amount: Number(inner.amount ?? opts.amountNaira) || opts.amountNaira,
    simulated: false,
  };
}

export type PayrantVerifyResult = {
  paid: boolean;
  amount: number;
  netAmount: number | null;
  fee: number;
  currencyCode: string;
  status: string;
  reference: string;
  accountNumber: string;
  bankName: string;
  paidAt: string | null;
};

/**
 * Authoritatively verify a Payrant checkout transaction via
 * `GET /transaction/api.php?action=verify&reference={reference}`.
 */
export async function verifyPayrantCheckout(
  reference: string
): Promise<PayrantVerifyResult> {
  const { ok, data } = await payrantFetch(
    `/transaction/api.php?action=verify&reference=${encodeURIComponent(reference)}`,
    { method: "GET" }
  );

  const inner =
    data.data && typeof data.data === "object" && !Array.isArray(data.data)
      ? (data.data as Record<string, unknown>)
      : {};

  const statusStr = String(inner.status ?? "").trim().toLowerCase();
  const amount = Number(inner.amount ?? 0);
  const netRaw = inner.net_amount != null ? Number(inner.net_amount) : NaN;
  const fee = Number(inner.fee ?? 0);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const safeNet =
    Number.isFinite(netRaw) && netRaw > 0 ? netRaw : null;
  const safeFee = Number.isFinite(fee) && fee >= 0 ? fee : 0;
  const currencyCode = String(inner.currency ?? "NGN").trim().toUpperCase();

  const paid =
    ok &&
    (data.status === true ||
      String(data.status ?? "").toLowerCase() === "success") &&
    (statusStr === "successful" ||
      statusStr === "success" ||
      statusStr === "paid" ||
      statusStr === "completed") &&
    currencyCode === "NGN" &&
    safeAmount > 0;

  return {
    paid,
    amount: safeAmount,
    netAmount: safeNet,
    fee: safeFee,
    currencyCode,
    status: statusStr || "unknown",
    reference: String(inner.reference ?? reference),
    accountNumber: String(inner.account_number ?? "").trim(),
    bankName: String(inner.bank_name ?? "PalmPay").trim(),
    paidAt: typeof inner.paid_at === "string" ? inner.paid_at : null,
  };
}

function hmacMatches(secret: string, rawBody: string, provided: string): boolean {
  if (!secret || !provided) return false;
  const hex = createHmac("sha256", secret).update(rawBody).digest("hex");
  if (digestEqual(hex, provided)) return true;
  const b64 = createHmac("sha256", secret).update(rawBody).digest("base64");
  const a = createHash("sha256").update(b64).digest();
  const b = createHash("sha256").update(provided.trim()).digest();
  return timingSafeEqual(a, b);
}

/**
 * Verify Payrant webhook authenticity via:
 * 1. Dedicated URL token (`?token=` or `?secret=` matching PAYRANT_WEBHOOK_SECRET),
 * 2. `X-Payrant-Signature` HMAC-SHA256 (hex or base64) with PAYRANT_WEBHOOK_SECRET, OR
 * 3. `X-Payrant-Signature` HMAC-SHA256 (hex or base64) with PAYRANT_API_KEY.
 */
export function verifyPayrantWebhookSignature(opts: {
  rawBody: string;
  signatureHeader: string | null;
  urlToken?: string | null;
}):
  | "signed-url-token"
  | "signed-webhook-secret"
  | "signed-api-key"
  | "unsigned"
  | "invalid" {
  const providedRaw = (opts.signatureHeader || "").trim();
  const provided = providedRaw.replace(/^sha256=/i, "").trim();
  const urlToken = (opts.urlToken || "").trim();
  const webhookSecret = payrantWebhookSecret();
  const apiKey = payrantApiKey();

  if (
    process.env.NODE_ENV !== "production" &&
    isPaymentSimulateMode() &&
    provided === "simulate"
  ) {
    return "signed-webhook-secret";
  }

  // 1. Cryptographic URL token (for Payrant dashboards that omit or use an undisclosed HMAC secret)
  if (webhookSecret && urlToken && digestEqual(webhookSecret, urlToken)) {
    return "signed-url-token";
  }

  // 2. HMAC-SHA256 header against explicit PAYRANT_WEBHOOK_SECRET
  if (webhookSecret && provided && hmacMatches(webhookSecret, opts.rawBody, provided)) {
    return "signed-webhook-secret";
  }

  // 3. HMAC-SHA256 header against PAYRANT_API_KEY
  if (apiKey && provided && hmacMatches(apiKey, opts.rawBody, provided)) {
    return "signed-api-key";
  }

  if (!provided && !urlToken) return "unsigned";
  return "invalid";
}
