import "server-only";

import nodemailer from "nodemailer";
import {
  buildOtpEmailHtml,
  buildOtpEmailSubject,
  buildOtpEmailText,
  type OtpEmailContent,
} from "@/lib/email/templates/otp";
import { ROOT_DOMAIN } from "@/lib/domains";

const BREVO_API = "https://api.brevo.com/v3/smtp/email";

function apiKey(): string | null {
  return (
    process.env.BREVO_API_KEY?.trim() ||
    process.env.BREVO_API_KEY_V3?.trim() ||
    null
  );
}

function smtpConfig() {
  const host =
    process.env.BREVO_SMTP_HOST?.trim() || "smtp-relay.brevo.com";
  const port = Number(process.env.BREVO_SMTP_PORT || "587");
  const user =
    process.env.BREVO_SMTP_USER?.trim() ||
    process.env.BREVO_SMTP_LOGIN?.trim();
  const pass =
    process.env.BREVO_SMTP_PASSWORD?.trim() ||
    process.env.BREVO_SMTP_KEY?.trim();
  return { host, port, user, pass };
}

export function isBrevoConfigured(): boolean {
  const { user, pass } = smtpConfig();
  return Boolean(apiKey() || (user && pass));
}

function transportMode(): "smtp" | "api" | "auto" {
  const raw = (process.env.BREVO_TRANSPORT || "auto").trim().toLowerCase();
  if (raw === "smtp" || raw === "api") return raw;
  return "auto";
}

function fromAddress(): { email: string; name: string } {
  const email =
    process.env.BREVO_FROM_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    `auth@${ROOT_DOMAIN}`;
  const name =
    process.env.BREVO_FROM_NAME?.trim() ||
    process.env.NEXT_PUBLIC_APP_NAME?.trim() ||
    "DataGrid";
  return { email, name };
}

function sanitizeHeaderName(raw?: string): string {
  if (!raw) return "";
  return raw.replace(/[\u0000-\u001f\u007f"<>\\,;\r\n]/g, "").trim().slice(0, 70);
}

function maskEmailForLog(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  const { host, port, user, pass } = smtpConfig();
  if (!user || !pass) return null;
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
  });
  return transporter;
}

/** Log actionable detail server-side, return generic safe message to callers. */
function handleBrevoFailure(context: string, rawMessage: string): string {
  console.error(`[email/brevo] ${context}:`, rawMessage);
  const lower = rawMessage.toLowerCase();
  if (lower.includes("abort") || lower.includes("timeout") || lower.includes("timed out")) {
    return "Email service took too long to respond. Try again shortly.";
  }
  return "Could not send email right now. Please try again shortly.";
}

async function sendViaApi(input: {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const key = apiKey();
  if (!key) return { ok: false, error: "Email delivery is not configured." };

  const from = fromAddress();
  const safeName =
    sanitizeHeaderName(input.to.name) || input.to.email.split("@")[0];
  const payload = {
    sender: { name: sanitizeHeaderName(from.name) || "DataGrid", email: from.email },
    to: [{ email: input.to.email, name: safeName }],
    subject: input.subject,
    htmlContent: input.html,
    ...(input.text ? { textContent: input.text } : {}),
  };

  try {
    const response = await fetch(BREVO_API, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": key,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });

    const body = (await response.json().catch(() => ({}))) as {
      messageId?: string;
      message?: string;
      code?: string;
    };

    if (!response.ok) {
      const raw =
        body.message || body.code || `Brevo API failed (${response.status})`;
      return { ok: false, error: handleBrevoFailure("API error", String(raw)) };
    }

    console.info("[email/brevo] API accepted", {
      messageId: body.messageId,
      to: maskEmailForLog(input.to.email),
    });
    return { ok: true, messageId: body.messageId };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Brevo API network error";
    return { ok: false, error: handleBrevoFailure("API network", message) };
  }
}

async function sendViaSmtp(input: {
  to: { email: string; name?: string };
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const transport = getTransporter();
  if (!transport) {
    return { ok: false, error: "Email delivery is not configured." };
  }

  const from = fromAddress();
  const safeRecipientName = sanitizeHeaderName(input.to.name);
  const safeFromName = sanitizeHeaderName(from.name) || "DataGrid";

  try {
    // Use structured Address objects so user-controlled names can never inject SMTP headers.
    const info = await transport.sendMail({
      from: { name: safeFromName, address: from.email },
      to: safeRecipientName
        ? { name: safeRecipientName, address: input.to.email }
        : input.to.email,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return { ok: true, messageId: info.messageId };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Brevo SMTP send failed";
    return { ok: false, error: handleBrevoFailure("SMTP error", message) };
  }
}

export async function sendBrevoEmail(input: {
  to: string | { email: string; name?: string };
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: true; messageId?: string } | { ok: false; error: string }> {
  const to =
    typeof input.to === "string"
      ? { email: input.to }
      : { email: input.to.email, name: input.to.name };

  const mode = transportMode();
  const payload = {
    to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  };

  if (mode === "smtp") return sendViaSmtp(payload);
  if (mode === "api") return sendViaApi(payload);

  if (apiKey()) {
    const viaApi = await sendViaApi(payload);
    if (viaApi.ok) return viaApi;
    if (getTransporter()) {
      const viaSmtp = await sendViaSmtp(payload);
      if (viaSmtp.ok) return viaSmtp;
      return viaSmtp;
    }
    return viaApi;
  }

  return sendViaSmtp(payload);
}

/** Branded DataGrid OTP email via Brevo. */
export async function sendBrevoOtpEmail(input: {
  to: string;
  name?: string;
  code: string;
  expiresInMinutes?: number;
  phoneHint?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const content: OtpEmailContent = {
    code: input.code,
    firstName: input.name,
    expiresInMinutes: input.expiresInMinutes,
    phoneHint: input.phoneHint,
  };

  return sendBrevoEmail({
    to: { email: input.to, name: input.name },
    subject: buildOtpEmailSubject(input.code),
    html: buildOtpEmailHtml(content),
    text: buildOtpEmailText(content),
  });
}
