import { BRAND, BRAND_TONES, type BrandTone } from "@/lib/brand-colors";
import { MARKETING_HOST, MARKETING_ORIGIN, ROOT_DOMAIN } from "@/lib/domains";
import { absoluteUrl, SITE_NAME } from "@/lib/site";

export const EMAIL_FONT =
  "Poppins,'Plus Jakarta Sans',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const EMAIL_CODE_FONT =
  "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace";

/**
 * Public base for images in email HTML.
 * Prefer a host that serves files with HTTP 200 (no redirect).
 * Many clients (Gmail/Outlook) block or skip redirected images.
 */
export function emailAssetUrl(path: string): string {
  const configured =
    process.env.EMAIL_ASSET_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";
  // The apex domain redirects to www, which breaks logos in inboxes.
  let base = configured || MARKETING_ORIGIN;
  try {
    const u = new URL(base);
    if (u.hostname === ROOT_DOMAIN) {
      u.hostname = MARKETING_HOST;
    }
    base = u.origin;
  } catch {
    base = MARKETING_ORIGIN;
  }
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Shared branded HTML shell for all transactional emails.
 * Table layout + inline CSS for Gmail / Outlook.
 *
 * Note: The small circle next to the sender name in Gmail is NOT this logo.
 * That is BIMI / Google brand profile — see Brevo BIMI docs. This HTML logo
 * only appears inside the opened message body.
 */
export function brandedEmailShell(opts: {
  preheader?: string;
  title: string;
  status?: { label: string; tone: BrandTone };
  bodyHtml: string;
  ctaLabel?: string;
  ctaHref?: string;
}): string {
  // PNG only (SVG often blocked). Direct www URL avoids apex 308 redirects.
  const logoUrl = emailAssetUrl("/icons/icon-192.png");
  const homeUrl = absoluteUrl("/");
  const privacyUrl = absoluteUrl("/privacy");
  const supportUrl = absoluteUrl("/support");
  const year = new Date().getFullYear();
  const ctaHref = opts.ctaHref || homeUrl;
  const ctaLabel = opts.ctaLabel || `Open ${SITE_NAME}`;
  const tone = opts.status ? BRAND_TONES[opts.status.tone] : null;
  const link = `color:${BRAND.moss};text-decoration:underline;`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(opts.title)} · ${SITE_NAME}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.canvas};color:${BRAND.forest};font-family:${EMAIL_FONT};">
  ${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</div>` : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${BRAND.canvas}" style="background:${BRAND.canvas};">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 4px 16px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td valign="middle"><img src="${logoUrl}" width="36" height="36" alt="" style="display:block;border:0;border-radius:8px;" /></td>
                  <td valign="middle" style="padding-left:10px;font-size:18px;font-weight:700;letter-spacing:-0.02em;color:${BRAND.forest};">${SITE_NAME}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="${BRAND.white}" style="background:${BRAND.white};border:1px solid ${BRAND.line};border-radius:20px;padding:28px 24px;">
              ${
                opts.status && tone
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;"><tr><td bgcolor="${tone.soft}" style="background:${tone.soft};border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600;color:${tone.text};">&#9679;&nbsp;${escapeHtml(opts.status.label)}</td></tr></table>`
                  : ""
              }
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${BRAND.forest};">${escapeHtml(opts.title)}</h1>
              ${opts.bodyHtml}
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
                <tr>
                  <td align="center" bgcolor="${BRAND.amber}" style="background:${BRAND.amber};border-radius:999px;">
                    <a href="${escapeHtml(ctaHref)}" style="display:block;padding:14px 22px;font-size:14px;font-weight:600;color:${BRAND.white};text-decoration:none;">${escapeHtml(ctaLabel)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 8px 0;font-size:12px;line-height:1.6;color:${BRAND.muted};" align="center">
              <p style="margin:0 0 6px;">Nigerian airtime, data &amp; bills, delivered with clear receipts.</p>
              <p style="margin:0 0 6px;">
                <a href="${homeUrl}" style="${link}">Home</a>
                &nbsp;·&nbsp;
                <a href="${privacyUrl}" style="${link}">Privacy</a>
                &nbsp;·&nbsp;
                <a href="${supportUrl}" style="${link}">Support</a>
              </p>
              <p style="margin:0;">© ${year} ${SITE_NAME} · Nigeria · ${ROOT_DOMAIN}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** The single forest block of an email: the amount that moved. */
export function amountCard(label: string, value: string): string {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
      <tr>
        <td align="center" bgcolor="${BRAND.forest}" style="background:${BRAND.forest};border-radius:16px;padding:20px 16px;">
          <div style="font-size:12px;color:${BRAND.mossLight};">${escapeHtml(label)}</div>
          <div style="margin-top:4px;font-family:'Plus Jakarta Sans',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:32px;font-weight:700;letter-spacing:-0.02em;color:${BRAND.white};">${escapeHtml(value)}</div>
        </td>
      </tr>
    </table>`;
}

export function detailRows(
  rows: { label: string; value: string; emphasize?: boolean }[]
): string {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">
      ${rows
        .map((r, i) => {
          const border = i === rows.length - 1 ? "0" : `1px solid ${BRAND.line}`;
          return `
        <tr>
          <td valign="top" style="padding:11px 12px 11px 0;border-bottom:${border};font-size:12px;color:${BRAND.muted};width:38%;">${escapeHtml(r.label)}</td>
          <td align="right" style="padding:11px 0;border-bottom:${border};font-size:${r.emphasize ? "16px" : "13px"};font-weight:${r.emphasize ? "700" : "600"};color:${BRAND.forest};word-break:break-word;${r.emphasize ? `font-family:${EMAIL_CODE_FONT};` : ""}">${escapeHtml(r.value)}</td>
        </tr>`;
        })
        .join("")}
    </table>`;
}
