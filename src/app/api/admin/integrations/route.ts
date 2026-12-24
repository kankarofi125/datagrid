import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { isBrevoConfigured } from "@/lib/email/brevo";
import { isPaymentSimulateMode } from "@/lib/payments/simulator";
import { redisEnabled } from "@/lib/redis";
import { isSendchampLive } from "@/lib/sendchamp";
import { getPremblyMode } from "@/lib/identity/prembly";
import { getRouterDiagnostics } from "@/lib/vtu/router-data";
import { apiAbsoluteUrl } from "@/lib/domains";

/** Live integration health for ERP dashboard */
export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const data = await cached(
    CacheKeys.adminIntegrations(),
    async () => {
      const [providers, engine] = await Promise.all([
        prisma.provider.findMany({ orderBy: { priority: "asc" } }),
        getRouterDiagnostics(),
      ]);
      const paymentMode = isPaymentSimulateMode() ? "simulate" : "live";

      return {
        integrations: [
          {
            id: "database",
            name: "Neon Postgres",
            category: "Infrastructure",
            status: process.env.DATABASE_URL?.startsWith("postgresql")
              ? "UP"
              : "MISCONFIGURED",
            detail: process.env.DATABASE_URL?.includes("pooler")
              ? "Pooled"
              : "Direct / unknown",
          },
          {
            id: "redis",
            name: "Upstash Redis",
            category: "Infrastructure",
            status: redisEnabled() ? "UP" : "OFF",
            detail: redisEnabled()
              ? "Shared idempotency, rate limits & VTU catalog cache"
              : "In-memory fallback",
          },
          {
            id: "otp-phone",
            name: "Sendchamp (SMS / WhatsApp)",
            category: "Messaging",
            status: isSendchampLive() ? "LIVE" : "SIMULATE",
            detail: process.env.OTP_MODE || "unset",
          },
          {
            id: "email-brevo",
            name: "Brevo (Email 2FA & Receipts)",
            category: "Messaging",
            status: isBrevoConfigured() ? "LIVE" : "OFF",
            detail: process.env.BREVO_TRANSPORT || "auto",
          },
          {
            id: "payrant",
            name: "Payrant (Dedicated VA & Checkout)",
            category: "Payments",
            status: process.env.PAYRANT_API_KEY?.trim() ? "LIVE" : "OFF",
            detail: `PalmPay dedicated NUBAN + instant checkout · ${process.env.PAYRANT_CREDIT_MODE === "gross" ? "gross credit" : "net credit"}`,
          },
          {
            id: "webhook-payrant",
            name: "Payrant Payment Webhook",
            category: "Payment Webhook",
            status: process.env.PAYRANT_API_KEY?.trim() ? "ACTIVE" : "OFF",
            detail: `${apiAbsoluteUrl("/webhooks/payrant")}${process.env.PAYRANT_WEBHOOK_SECRET?.trim() ? " · HMAC webhook secret" : " · HMAC API key"}`,
          },
          {
            id: "paystack",
            name: "Paystack",
            category: "Payments",
            status: process.env.PAYSTACK_SECRET_KEY?.trim()
              ? "CONFIGURED"
              : paymentMode === "simulate"
                ? "SIMULATE"
                : "OFF",
            detail: paymentMode,
          },
          {
            id: "flutterwave",
            name: "Flutterwave",
            category: "Payments",
            status: process.env.FLUTTERWAVE_SECRET_KEY?.trim()
              ? "CONFIGURED"
              : "OFF",
            detail: "Disabled (no live webhook)",
          },
          {
            id: "monnify",
            name: "Monnify",
            category: "Payments",
            status: process.env.MONNIFY_API_KEY?.trim() ? "CONFIGURED" : "OFF",
            detail: process.env.MONNIFY_ENV || "sandbox",
          },
          {
            id: "webhook-alrahuz",
            name: "Alrahuz Order Webhook",
            category: "VTU Webhook",
            status: process.env.ALRAHUZ_TOKEN?.trim() ? "ACTIVE" : "OFF",
            detail: `${apiAbsoluteUrl("/webhooks/alrahuz")}${process.env.ALRAHUZ_WEBHOOK_SECRET?.trim() ? " · secret enforced" : " · server-requery verified"}`,
          },
          (() => {
            const mode = getPremblyMode();
            return {
              id: "prembly-identity",
              name: "Prembly (Identity & Verification)",
              category: "Identity / KYC",
              status: mode === "LIVE" ? "LIVE" : mode === "SANDBOX" ? "SIMULATE" : "OFF",
              detail:
                mode === "LIVE"
                  ? "Live NIN, BVN, TIN, CAC & FRSC checks"
                  : mode === "SANDBOX"
                    ? "Sandbox test key active (test_sk_)"
                    : "PREMBLY_API_KEY not configured",
            };
          })(),
          ...providers.map((provider) => {
            const isRouter = provider.code === "ROUTER_DATA";
            const routerSummary = isRouter
              ? ` · ${engine.summary.dataEnabled} data / ${engine.summary.billsEnabled} bills providers`
              : "";
            return {
              id: `vtu-${provider.code}`,
              name: provider.name,
              category: "VTU",
              status: provider.isActive ? "ACTIVE" : "DISABLED",
              detail: `${provider.role} · ${Number(provider.successRate).toFixed(1)}% success${routerSummary}`,
            };
          }),
        ],
      };
    },
    { ttl: CacheTTL.operational, tags: [CacheTags.admin] }
  );

  return privateJson(data);
}
