import brandMark from "@/img/datagrid-mark.png";
import { BRAND, BRAND_TONES, type BrandTone } from "@/lib/brand-colors";
import { formatNaira } from "@/lib/money";
import {
  faceValueOf,
  receiptAmountLabel,
  tokenChunks,
  valueRows,
  type TransferIn,
} from "@/lib/receipt-text";
import { ROOT_DOMAIN } from "@/lib/domains";

export type ReceiptData = {
  orderRef: string;
  service: string;
  status: string;
  amount: number;
  phone?: string | null;
  networkCode?: string | null;
  meterNumber?: string | null;
  smartCardNumber?: string | null;
  customerName?: string | null;
  payerName?: string | null;
  /** Set only for money received from another wallet. */
  transferIn?: TransferIn | null;
  channel?: string | null;
  token?: string | null;
  packageCode?: string | null;
  deliveredAt?: string | Date | null;
  createdAt?: string | Date | null;
  meta?: { planName?: string; faceValue?: number } | null;
};

function resolveChannel(r: ReceiptData): string {
  if (r.channel) return r.channel;
  const s = (r.service || "").toUpperCase();
  if (s === "WALLET_FUND") return "Dedicated Virtual Account";
  if (s === "WALLET_TRANSFER") return "DataGrid Instant Transfer";
  if (s === "COMMISSION_PAYOUT") return "Commission Balance";
  return "DataGrid Wallet";
}

function resolveStatusMeta(status: string): {
  label: string;
  headline: string;
  tone: BrandTone;
} {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "COMPLETED" || s === "SUCCESS") {
    return { label: "Completed", headline: "Transaction successful", tone: "success" };
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return { label: "Processing", headline: "Transaction processing", tone: "warning" };
  }
  if (s === "REFUNDED") {
    return { label: "Refunded", headline: "Transaction refunded", tone: "neutral" };
  }
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : "Failed",
    headline: "Transaction failed",
    tone: "danger",
  };
}

/** 24x24 stroke paths for the status circle. */
const STATUS_ICONS: Record<BrandTone, string> = {
  success: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  warning: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  danger: '<path d="M7 7l10 10M17 7L7 17"/>',
  neutral: '<path d="M9 7L5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-2"/>',
};

function statusIcon(tone: BrandTone, size: number) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STATUS_ICONS[tone]}</svg>`;
}

function buildSvgBarcode(orderRef: string): string {
  let hash = 2166136261;
  for (let i = 0; i < orderRef.length; i++) {
    hash ^= orderRef.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < 26; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    bars.push(1 + (Math.abs(hash) % 3));
  }
  const total = bars.reduce((a, b) => a + b + 1.2, 0);
  const unit = 104 / total;
  let x = 0;
  const rects = bars
    .map((w) => {
      const rx = x.toFixed(2);
      const rw = (w * unit).toFixed(2);
      x += (w + 1.2) * unit;
      return `<rect x="${rx}" y="0" width="${rw}" height="28" rx="0.5"/>`;
    })
    .join("");
  return `<svg width="100%" height="28" viewBox="0 0 104 28" preserveAspectRatio="none" fill="${BRAND.forest}" aria-hidden="true">${rects}</svg>`;
}

/** Standalone HTML receipt with print and PDF download toolbar. */
export function receiptHtml(
  r: ReceiptData,
  opts?: { autoPrint?: boolean; pdfUrl?: string }
) {
  const plan = r.meta?.planName || "";
  const st = resolveStatusMeta(r.status);
  const tone = BRAND_TONES[st.tone];
  const service = humanize(r.service);
  const channel = resolveChannel(r);
  const formatted = formatNaira(r.amount);
  const dotIdx = formatted.lastIndexOf(".");
  const whole = dotIdx > 0 ? formatted.slice(0, dotIdx) : formatted;
  const frac = dotIdx > 0 ? formatted.slice(dotIdx) : "";
  const issuedAt = r.deliveredAt || r.createdAt;
  const issuedLabel = issuedAt ? `${formatReceiptDate(issuedAt)} WAT` : "Issued instantly";
  const amountLabel = receiptAmountLabel(r.service, r.status, Boolean(r.transferIn));
  const amountSize =
    formatted.length > 21
      ? "amount amount-sm"
      : formatted.length > 15
        ? "amount amount-md"
        : "amount";
  const summaryLine = r.transferIn
    ? `From ${r.transferIn.sender}`
    : [plan || service, r.phone || r.meterNumber || r.smartCardNumber]
        .filter(Boolean)
        .join(" · ");

  return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>DataGrid Receipt · ${escapeHtml(r.orderRef)}</title>
<style>
  :root{--canvas:${BRAND.canvas};--card:${BRAND.white};--forest:${BRAND.forest};--muted:${BRAND.muted};--line:${BRAND.line};--well:${BRAND.well};--red:${BRAND.amber};--moss:${BRAND.mossLight}}
  *,*::before,*::after{box-sizing:border-box}
  body{margin:0;background:var(--canvas);color:var(--forest);font-family:Poppins,"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .num{font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-variant-numeric:tabular-nums}
  .page{width:min(100% - 28px,460px);margin:24px auto 40px}
  .toolbar{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-bottom:16px}
  .btn{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 20px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--forest);font-family:inherit;font-size:13px;font-weight:600;line-height:1;text-decoration:none;cursor:pointer}
  .btn:hover{border-color:var(--moss)}
  .btn-primary{background:var(--red);border-color:var(--red);color:#fff}
  .btn-primary:hover{border-color:var(--red);filter:brightness(.92)}
  .receipt{border:1px solid var(--line);border-radius:24px;background:var(--card);box-shadow:0 24px 56px -36px rgba(12,27,46,.3)}
  .pad{padding:24px 26px}
  .masthead{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .brand{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:700;letter-spacing:-.02em}
  .brand img{display:block;width:36px;height:36px}
  .kind{font-size:12px;font-weight:500;color:var(--muted);text-align:right}
  .hero{text-align:center;padding:28px 0 4px}
  .status-icon{display:inline-grid;place-items:center;width:56px;height:56px;border-radius:50%;background:${tone.soft};color:${tone.text}}
  .headline{margin:12px 0 0;font-size:14px;font-weight:600;color:${tone.text}}
  .amount{margin:8px 0 0;font-size:42px;font-weight:700;letter-spacing:-.03em;line-height:1.1;white-space:nowrap}
  .amount-md{font-size:33px}.amount-sm{font-size:26px}
  .frac{font-size:.6em;font-weight:600;color:var(--muted)}
  .amount-label{margin:6px 0 0;font-size:12px;color:var(--muted)}
  .summary{margin:4px 0 0;font-size:14px;font-weight:500;overflow-wrap:anywhere}
  .tear{position:relative;height:24px;overflow:hidden}
  .tear::before,.tear::after{content:"";position:absolute;top:0;width:24px;height:24px;border-radius:50%;background:var(--canvas);border:1px solid var(--line)}
  .tear::before{left:-13px}.tear::after{right:-13px}
  .tear i{position:absolute;left:22px;right:22px;top:11px;border-top:2px dashed var(--line)}
  .details{padding-top:8px}
  .row{display:flex;align-items:baseline;justify-content:space-between;gap:20px;padding:11px 0;border-bottom:1px solid var(--line)}
  .row:last-child{border-bottom:0}
  .row-k{font-size:12.5px;color:var(--muted);flex:0 0 auto}
  .row-v{min-width:0;font-size:13px;font-weight:600;text-align:right;overflow-wrap:anywhere}
  .row-v.accent{color:${tone.text}}
  .token-vault{margin-top:16px;padding:16px 18px;border-radius:16px;background:var(--forest);color:#fff}
  .token-k{font-size:12px;font-weight:500;color:var(--moss)}
  .token-v{margin-top:8px;font-family:"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:20px;font-weight:600;letter-spacing:.06em;line-height:1.45;overflow-wrap:anywhere}
  .token-v div+div{margin-top:8px}
  .token-v span{white-space:nowrap}
  .token-v span.long{white-space:normal}
  .foot{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-top:8px;padding:18px 26px 22px;border-top:1px solid var(--line)}
  .verify strong{display:block;font-size:12.5px;font-weight:600}
  .verify span{display:block;margin-top:3px;font-size:11px;color:var(--muted);line-height:1.5}
  .barcode{flex:0 0 auto;min-width:104px;text-align:right}
  .barcode svg{display:block}
  .barcode-ref{margin-top:3px;white-space:nowrap;font-size:11px;color:var(--muted)}
  @media(max-width:480px){.pad{padding:20px 18px}.amount{font-size:36px}.amount-md{font-size:29px}.amount-sm{font-size:23px}.foot{flex-direction:column;align-items:flex-start;padding:16px 18px 20px}.barcode{text-align:left}.btn{flex:1}}
  @media print{body{background:#fff}.page{width:100%;max-width:460px;margin:0 auto}.toolbar{display:none!important}.receipt{box-shadow:none}.tear::before,.tear::after{background:#fff}}
</style>
</head>
<body>
<main class="page">
 <div class="toolbar">
  <button type="button" class="btn" onclick="window.print()">Print</button>
  ${opts?.pdfUrl ? `<a class="btn btn-primary" href="${escapeHtml(opts.pdfUrl)}">Download PDF</a>` : ""}
 </div>
 <article class="receipt">
  <div class="pad">
   <header class="masthead">
    <div class="brand"><img src="${escapeHtml(brandMark.src)}" alt="" width="36" height="36"/>DataGrid</div>
    <div class="kind">Transaction receipt</div>
   </header>
   <section class="hero">
    <span class="status-icon">${statusIcon(st.tone, 28)}</span>
    <p class="headline">${escapeHtml(st.headline)}</p>
    <p class="${amountSize} num">${escapeHtml(whole)}${frac ? `<span class="frac">${escapeHtml(frac)}</span>` : ""}</p>
    <p class="amount-label">${escapeHtml(amountLabel)}</p>
    <p class="summary">${escapeHtml(summaryLine)}</p>
   </section>
  </div>
  <div class="tear" aria-hidden="true"><i></i></div>
  <div class="pad" style="padding-top:0">
   <section class="details">
    ${receiptRow("Transaction reference", r.orderRef, true)}
    ${receiptRow("Date & time", issuedLabel, true)}
    ${receiptRow("Service category", service)}
    ${plan ? receiptRow("Product / package", plan) : ""}
    ${valueRows(r.service, r.amount, faceValueOf(r.meta))
      .map((row) => receiptRow(row.label, formatNaira(row.naira), true))
      .join("")}
    ${r.transferIn ? receiptRow("Sender", r.transferIn.sender) + receiptRow("Recipient", r.transferIn.recipient) : ""}
    ${r.phone && !r.transferIn ? receiptRow("Recipient", r.phone, true) : ""}
    ${r.networkCode ? receiptRow("Network / provider", r.networkCode) : ""}
    ${r.meterNumber ? receiptRow("Meter number", r.meterNumber, true) : ""}
    ${r.smartCardNumber ? receiptRow("Smart card / IUC", r.smartCardNumber, true) : ""}
    ${r.customerName ? receiptRow("Beneficiary / customer", r.customerName) : ""}
    ${r.payerName && !r.transferIn ? receiptRow("Account holder", r.payerName) : ""}
    ${receiptRow("Payment channel", channel)}
    ${receiptRow("Status", st.label, false, true)}
   </section>
   ${
     r.token
       ? `<section class="token-vault"><div class="token-k">Token / PIN · keep private</div><div class="token-v">${tokenHtml(r.token)}</div></section>`
       : ""
   }
  </div>
  <footer class="foot">
   <div class="verify">
    <strong>Verified by DataGrid</strong>
    <span>${escapeHtml(`Electronically generated record · ${ROOT_DOMAIN}`)}<br/>No signature required. Quote the reference for support.</span>
   </div>
   <div class="barcode">
    ${buildSvgBarcode(r.orderRef)}
    <div class="barcode-ref num">${escapeHtml(r.orderRef)}</div>
   </div>
  </footer>
 </article>
</main>
${opts?.autoPrint ? '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},250)})</script>' : ""}
</body>
</html>`;
}

/** One block per token; lines may only break between hyphen or space groups. */
function tokenHtml(token: string) {
  return tokenChunks(token)
    .map(
      (chunks) =>
        `<div>${chunks
          .map((c) => `<span${c.length > 9 ? ' class="long"' : ""}>${escapeHtml(c.trimEnd())}</span>${/\s$/.test(c) ? " " : "<wbr>"}`)
          .join("")}</div>`
    )
    .join("");
}

function receiptRow(label: string, value: string, mono = false, accent = false) {
  const cls = [
    "row-v",
    mono ? "num" : "",
    accent ? "accent" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<div class="row"><span class="row-k">${escapeHtml(label)}</span><span class="${cls}">${escapeHtml(value)}</span></div>`;
}

function humanize(value: string) {
  const map: Record<string, string> = {
    DATA: "Data Bundle",
    AIRTIME: "Airtime Top-Up",
    ELECTRICITY: "Electricity Bill",
    CABLE: "Cable TV Subscription",
    EXAM_PIN: "Education PIN",
    IDENTITY: "Identity Verification",
    WALLET_FUND: "Wallet Deposit",
    WALLET_TRANSFER: "Wallet Transfer",
    COMMISSION_PAYOUT: "Commission Payout",
    MANUAL_CREDIT: "Wallet Adjustment",
  };
  const key = (value || "").toUpperCase();
  if (map[key]) return map[key];
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatReceiptDate(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Issued instantly";
  return new Intl.DateTimeFormat("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  }).format(date);
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
