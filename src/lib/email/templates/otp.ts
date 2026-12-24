import { absoluteUrl, SITE_NAME } from "@/lib/site";
import { BRAND } from "@/lib/brand-colors";
import {
  brandedEmailShell,
  EMAIL_CODE_FONT,
  escapeHtml,
} from "@/lib/email/templates/layout";

export type OtpEmailContent = {
  code: string;
  firstName?: string;
  /** Minutes until expiry */
  expiresInMinutes?: number;
  /** Phone last-4 for context, e.g. ••••9851 */
  phoneHint?: string;
};

/**
 * Branded HTML OTP email (sent via Brevo only).
 * Table layout + inline CSS for Gmail / Outlook compatibility.
 */
export function buildOtpEmailHtml(input: OtpEmailContent): string {
  const name = (input.firstName || "there").trim() || "there";
  const minutes = input.expiresInMinutes ?? 2;
  const digits = input.code.replace(/\D/g, "").slice(0, 8);
  const codeBoxes = digits
    .split("")
    .map(
      (d) =>
        `<td align="center" valign="middle" bgcolor="${BRAND.well}" style="width:36px;height:48px;border-radius:10px;background:${BRAND.well};font-family:${EMAIL_CODE_FONT};font-size:22px;font-weight:700;color:${BRAND.forest};">${d}</td>`
    )
    .join('<td style="width:6px;"></td>');

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:${BRAND.forest};">
      Hi ${escapeHtml(name)},
    </p>
    <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:${BRAND.muted};">
      Use this one-time code to continue on ${SITE_NAME}${input.phoneHint ? ` for <strong style="color:${BRAND.forest};">${escapeHtml(input.phoneHint)}</strong>` : ""}.
      It expires in <strong style="color:${BRAND.forest};">${minutes} minutes</strong>.
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 10px;">
      <tr>${codeBoxes}</tr>
    </table>
    <p style="margin:0 0 22px;text-align:center;font-size:13px;color:${BRAND.muted};">
      Or copy it: <strong style="font-family:${EMAIL_CODE_FONT};color:${BRAND.forest};letter-spacing:.16em;">${escapeHtml(digits)}</strong>
    </p>
    <p style="margin:0;padding-top:16px;border-top:1px solid ${BRAND.line};font-size:13px;line-height:1.55;color:${BRAND.muted};">
      <strong style="color:${BRAND.forest};">Security tip:</strong>
      ${SITE_NAME} will never ask for this code, your PIN, or your password by phone or chat.
      If you did not request this, you can ignore this email.
    </p>
  `;

  return brandedEmailShell({
    title: "Verify your number",
    bodyHtml,
  });
}

export function buildOtpEmailSubject(code?: string): string {
  // Avoid putting the full code in subject (better for privacy / anti-phishing).
  void code;
  return `${SITE_NAME} verification code`;
}

export function buildOtpEmailText(input: OtpEmailContent): string {
  const name = input.firstName || "there";
  const minutes = input.expiresInMinutes ?? 2;
  return [
    `Hi ${name},`,
    "",
    `Your ${SITE_NAME} verification code is ${input.code}.`,
    `It expires in ${minutes} minutes.`,
    "",
    "If you did not request this, ignore this email.",
    "",
    absoluteUrl("/"),
  ].join("\n");
}
