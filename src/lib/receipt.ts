import brandMark from "@/img/image.png";
import { formatNaira } from "@/lib/money";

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
  channel?: string | null;
  token?: string | null;
  packageCode?: string | null;
  deliveredAt?: string | Date | null;
  createdAt?: string | Date | null;
  meta?: { planName?: string } | null;
};

function resolveChannel(r: ReceiptData): string {
  if (r.channel) return r.channel;
  const s = (r.service || "").toUpperCase();
  if (s === "WALLET_FUND") return "Dedicated Virtual Account";
  if (s === "WALLET_TRANSFER") return "DataGrid Instant Transfer";
  if (s === "COMMISSION_PAYOUT") return "Commission Balance";
  return "DataGrid Wallet";
}

function resolveStatusMeta(status: string) {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "COMPLETED" || s === "SUCCESS") {
    return {
      label: "Completed",
      headline: "Transaction Successful",
      bg: "#ECFDF3",
      border: "#B7EBD0",
      text: "#0E6B42",
      dot: "#168653",
    };
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return {
      label: "Processing",
      headline: "Transaction Processing",
      bg: "#FEF7E6",
      border: "#F5D28C",
      text: "#8A5608",
      dot: "#D98E1F",
    };
  }
  if (s === "REFUNDED") {
    return {
      label: "Refunded",
      headline: "Transaction Refunded",
      bg: "#F3F4F6",
      border: "#D1D5DB",
      text: "#374151",
      dot: "#6B7280",
    };
  }
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : "Failed",
    headline: "Transaction Failed",
    bg: "#FEF2F2",
    border: "#FECACA",
    text: "#B91C1C",
    dot: "#DC2626",
  };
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
  return `<svg width="104" height="28" viewBox="0 0 104 28" fill="rgba(7,36,25,0.72)" aria-hidden="true">${rects}</svg>`;
}

export function receiptPlainText(r: ReceiptData) {
  const st = resolveStatusMeta(r.status);
  const service = humanize(r.service);
  const issuedAt = r.deliveredAt || r.createdAt;
  const lines = [
    "DATAGRID — OFFICIAL TRANSACTION RECEIPT",
    "========================================",
    `Status:      ${st.label}`,
    `Amount:      ${formatNaira(r.amount)}`,
    `Service:     ${service}`,
  ];
  if (r.meta?.planName) lines.push(`Product:     ${r.meta.planName}`);
  if (r.phone) lines.push(`Recipient:   ${r.phone}`);
  if (r.networkCode) lines.push(`Provider:    ${r.networkCode}`);
  if (r.meterNumber) lines.push(`Meter No.:   ${r.meterNumber}`);
  if (r.smartCardNumber) lines.push(`Smart Card:  ${r.smartCardNumber}`);
  if (r.customerName) lines.push(`Beneficiary: ${r.customerName}`);
  if (r.payerName) lines.push(`Account:     ${r.payerName}`);
  if (r.token) lines.push(`Token / PIN: ${r.token}`);
  lines.push(`Reference:   ${r.orderRef}`);
  lines.push(`Channel:     ${resolveChannel(r)}`);
  if (issuedAt) lines.push(`Date (WAT):  ${formatReceiptDate(issuedAt)}`);
  lines.push(
    "----------------------------------------",
    "Verified by DataGrid · datagrid-ng.com",
    "Electronically generated official record. Quote your reference for support."
  );
  return lines.join("\n");
}

/** Matured, bank-grade HTML receipt view with clean print-to-PDF and direct download toolbar. */
export function receiptHtml(
  r: ReceiptData,
  opts?: { autoPrint?: boolean; pdfUrl?: string; txtUrl?: string }
) {
  const plan = r.meta?.planName || "";
  const st = resolveStatusMeta(r.status);
  const service = humanize(r.service);
  const channel = resolveChannel(r);
  const formatted = formatNaira(r.amount);
  const dotIdx = formatted.lastIndexOf(".");
  const whole = dotIdx > 0 ? formatted.slice(0, dotIdx) : formatted;
  const frac = dotIdx > 0 ? formatted.slice(dotIdx) : "";
  const issuedAt = r.deliveredAt || r.createdAt;
  const issuedLabel = issuedAt ? `${formatReceiptDate(issuedAt)} WAT` : "Issued instantly";
  const amountLabel =
    r.service.toUpperCase() === "WALLET_FUND" ? "Amount Credited" : "Amount Paid";
  const amountSize =
    formatted.length > 21
      ? "amount amount-sm"
      : formatted.length > 15
        ? "amount amount-md"
        : "amount";
  const summaryLine = [plan || service, r.phone || r.meterNumber || r.smartCardNumber]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>DataGrid Receipt · ${escapeHtml(r.orderRef)}</title>
<style>
  :root{--bg:#f1efe9;--card:#ffffff;--ink:#0b2219;--muted:#5e6e66;--green:#168653;--deep:#072d20;--gold:#d49430;--line:rgba(11,34,25,.10)}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;-webkit-font-smoothing:antialiased;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .page{width:min(100% - 28px,540px);margin:24px auto 40px}
  .toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
  .toolbar-title{font-size:12px;font-weight:600;color:var(--muted)}
  .toolbar-actions{display:flex;flex-wrap:wrap;gap:8px}
  .btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:#fff;color:var(--ink);font-size:12px;font-weight:600;text-decoration:none;cursor:pointer}
  .btn:hover{border-color:rgba(22,134,83,.4);color:var(--green)}
  .btn-primary{background:var(--deep);border-color:var(--deep);color:#fff}
  .btn-primary:hover{background:#0d4230;color:#fff}
  .receipt{position:relative;overflow:hidden;border:1px solid rgba(11,34,25,.12);border-radius:20px;background:var(--card);box-shadow:0 24px 64px -32px rgba(7,36,25,.28)}
  .accent-bar{height:5px;background:linear-gradient(90deg,#072d20 0%,#168653 70%,#d49430 100%)}
  .watermark{pointer-events:none;position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:84px;transform:rotate(-24deg);opacity:.03;font-size:28px;font-weight:800;letter-spacing:.22em;color:var(--deep);user-select:none}
  .content{position:relative;z-index:1;padding:24px 26px 26px}
  .mono{font-family:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}
  .masthead{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
  .brand{display:flex;align-items:center;gap:12px;min-width:0}
  .mark{width:40px;height:40px;flex:0 0 auto;border-radius:10px;overflow:hidden;border:1px solid var(--line);background:#fff}
  .mark img{width:100%;height:100%;object-fit:contain;transform:scale(1.52) translate(-5%,3%)}
  .brand-name{font-size:18px;font-weight:700;letter-spacing:-.025em;color:var(--deep);line-height:1.15}
  .brand-sub{margin-top:3px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.14em;color:var(--muted)}
  .status-col{text-align:right;flex:0 0 auto}
  .pill{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;border:1px solid ${st.border};background:${st.bg};color:${st.text};font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.1em}
  .pill i{width:6px;height:6px;border-radius:50%;background:${st.dot};display:inline-block}
  .issued{margin-top:6px;font-size:10px;color:var(--muted)}
  .summary-box{margin-top:20px;padding:18px 20px;border-radius:14px;border:1px solid rgba(11,34,25,.08);background:#f7f8f5}
  .summary-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
  .caption{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:var(--muted)}
  .headline{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:${st.text}}
  .amount{margin:8px 0 0;font-size:34px;font-weight:700;letter-spacing:-.04em;line-height:1.05;color:var(--deep);font-variant-numeric:tabular-nums;white-space:nowrap}
  .amount-md{font-size:28px}.amount-sm{font-size:23px}
  .frac{font-size:.62em;font-weight:600;opacity:.48}
  .summary-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;font-size:12px;color:#4f5f57}
  .section-label{margin:22px 0 8px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:var(--green)}
  .details{border-top:1px solid var(--line)}
  .row{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;padding:11px 0;border-bottom:1px solid rgba(11,34,25,.07)}
  .row:last-child{border-bottom:0}
  .row-k{font-size:12px;color:var(--muted);flex:0 0 auto}
  .row-v{font-size:12.5px;font-weight:600;color:var(--ink);text-align:right;word-break:break-word}
  .row-v.accent{color:${st.text}}
  .token-vault{margin-top:18px;padding:16px 18px;border-radius:14px;background:var(--deep);color:#fff}
  .token-k{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.15em;color:#f2a63d}
  .token-v{margin-top:10px;font-size:20px;font-weight:700;letter-spacing:.12em;word-break:break-all;line-height:1.45}
  .foot{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:22px;padding-top:16px;border-top:1px solid var(--line)}
  .verify{display:flex;align-items:center;gap:10px;min-width:0}
  .shield{display:grid;width:30px;height:30px;flex:0 0 auto;place-items:center;border-radius:50%;background:rgba(22,134,83,.1);color:var(--green);font-size:14px;font-weight:700}
  .verify strong{display:block;font-size:11.5px;font-weight:700;color:var(--ink)}
  .verify span{display:block;margin-top:2px;font-size:10.5px;color:var(--muted);line-height:1.4}
  .barcode{flex:0 0 auto;text-align:right}
  .barcode-ref{margin-top:3px;font-size:9px;color:var(--muted);letter-spacing:.06em}
  @media(max-width:480px){.content{padding:18px 18px 20px}.amount{font-size:28px}.foot{flex-direction:column;align-items:flex-start}.barcode{text-align:left}}
  @media print{body{background:#fff}.page{width:100%;max-width:540px;margin:0 auto}.toolbar{display:none!important}.receipt{box-shadow:none;border:1px solid rgba(11,34,25,.14)}}
</style>
</head>
<body>
<main class="page">
 <div class="toolbar">
  <span class="toolbar-title mono">Official Receipt · ${escapeHtml(r.orderRef)}</span>
  <div class="toolbar-actions">
   ${opts?.pdfUrl ? `<a class="btn btn-primary" href="${escapeHtml(opts.pdfUrl)}">Download PDF</a>` : ""}
   <button type="button" class="btn" onclick="window.print()">Print</button>
   ${opts?.txtUrl ? `<a class="btn" href="${escapeHtml(opts.txtUrl)}">TXT</a>` : ""}
  </div>
 </div>
 <article class="receipt">
  <div class="accent-bar"></div>
  <div class="watermark" aria-hidden="true"><span>DATAGRID · VERIFIED</span><span>DATAGRID · VERIFIED</span></div>
  <div class="content">
   <header class="masthead">
    <div class="brand">
     <span class="mark"><img src="${escapeHtml(brandMark.src)}" alt="DataGrid"/></span>
     <div>
      <div class="brand-name">DataGrid</div>
      <div class="brand-sub mono">Official Transaction Receipt</div>
     </div>
    </div>
    <div class="status-col">
     <span class="pill mono"><i></i>${escapeHtml(st.label)}</span>
     <div class="issued mono">${escapeHtml(issuedLabel)}</div>
    </div>
   </header>

   <section class="summary-box">
    <div class="summary-top">
     <span class="caption mono">${escapeHtml(amountLabel)}</span>
     <span class="headline mono">${escapeHtml(st.headline)}</span>
    </div>
    <p class="${amountSize}">${escapeHtml(whole)}${frac ? `<span class="frac">${escapeHtml(frac)}</span>` : ""}</p>
    <div class="summary-foot">
     <span>${escapeHtml(summaryLine)}</span>
     <span class="mono" style="font-size:11px">${escapeHtml(channel)}</span>
    </div>
   </section>

   <p class="section-label mono">Transaction Details</p>
   <section class="details">
    ${receiptRow("Transaction Reference", r.orderRef, true)}
    ${receiptRow("Date & Time", issuedLabel, true)}
    ${receiptRow("Service Category", service)}
    ${plan ? receiptRow("Product / Package", plan) : ""}
    ${r.phone ? receiptRow("Recipient", r.phone, true) : ""}
    ${r.networkCode ? receiptRow("Network / Provider", r.networkCode, true) : ""}
    ${r.meterNumber ? receiptRow("Meter Number", r.meterNumber, true) : ""}
    ${r.smartCardNumber ? receiptRow("Smart Card / IUC", r.smartCardNumber, true) : ""}
    ${r.customerName ? receiptRow("Beneficiary / Customer", r.customerName) : ""}
    ${r.payerName ? receiptRow("Account Holder", r.payerName) : ""}
    ${receiptRow("Payment Channel", channel)}
    ${receiptRow("Status", st.label, false, true)}
   </section>

   ${
     r.token
       ? `<section class="token-vault"><div class="token-k mono">Token / PIN · Keep Private</div><div class="token-v mono">${escapeHtml(r.token)}</div></section>`
       : ""
   }

   <footer class="foot">
    <div class="verify">
     <span class="shield">✓</span>
     <div>
      <strong>Verified by DataGrid</strong>
      <span>Electronically generated official record · datagrid-ng.com<br/>No signature required · Quote reference for support</span>
     </div>
    </div>
    <div class="barcode">
     ${buildSvgBarcode(r.orderRef)}
     <div class="barcode-ref mono">${escapeHtml(r.orderRef.slice(-12))}</div>
    </div>
   </footer>
  </div>
 </article>
</main>
${opts?.autoPrint ? '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},250)})</script>' : ""}
</body>
</html>`;
}

function receiptRow(label: string, value: string, mono = false, accent = false) {
  const cls = [
    "row-v",
    mono ? "mono" : "",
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
