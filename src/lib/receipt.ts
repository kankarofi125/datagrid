import { BRAND, BRAND_TONES, MARK } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import {
  faceValueOf,
  receiptAmountLabel,
  receiptDate,
  receiptRows,
  receiptStatus,
  receiptSummary,
  tokenChunks,
  type ReceiptFacts,
  type TransferIn,
} from "@/lib/receipt-text";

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

/** An order as stored, as the facts a receipt shows. */
export function receiptFacts({ meta, deliveredAt, createdAt, ...order }: ReceiptData): ReceiptFacts {
  return { ...order, planName: meta?.planName, faceValue: faceValueOf(meta), issuedAt: deliveredAt || createdAt };
}

const MARK_SVG = `<svg width="30" height="30" viewBox="0 0 ${MARK.size} ${MARK.size}" aria-hidden="true">${MARK.at
  .map(
    ([x, y], i) =>
      `<rect x="${x}" y="${y}" width="${MARK.square}" height="${MARK.square}" rx="${MARK.radius}" fill="${i === 3 ? BRAND.amber : BRAND.white}"/>`
  )
  .join("")}</svg>`;

/** A receipt as a web page of its own, with buttons to print it and save it as a PDF. */
export function receiptHtml(order: ReceiptData, opts?: { autoPrint?: boolean; pdfUrl?: string }) {
  const r = receiptFacts(order);
  const status = receiptStatus(r.status);
  const amount = formatNaira(r.amount);
  const dot = amount.lastIndexOf(".");
  const size = amount.length > 21 ? 26 : amount.length > 15 ? 34 : 46;

  return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>DataGrid receipt ${escapeHtml(r.orderRef)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:${BRAND.canvas};color:${BRAND.ink};font-family:Archivo,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  main{width:min(100% - 24px,460px);margin:16px auto 32px;display:grid;gap:8px}
  .bar{display:flex;gap:8px}
  .btn{flex:1;display:grid;place-items:center;height:48px;border:0;border-radius:14px;background:${BRAND.white};color:${BRAND.ink};font-family:inherit;font-size:15px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer}
  .btn.go{background:${BRAND.amber}}
  .tile{border-radius:22px;background:${BRAND.white};padding:22px}
  .top{background:${BRAND.forest};color:${BRAND.white}}
  .name{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:700;letter-spacing:-.03em}
  .state{margin:36px 0 0;font-size:16px;font-weight:700;color:${BRAND_TONES[status.tone].onForest}}
  .amount{margin:8px 0 0;font-size:${size}px;font-weight:700;letter-spacing:-.035em;line-height:1.05;white-space:nowrap}
  .amount small{font-size:.55em;color:${BRAND.mossLight}}
  .soft{margin:6px 0 0;font-size:13px;color:${BRAND.mossLight}}
  .what{margin:16px 0 0;font-size:16px;font-weight:700;overflow-wrap:anywhere}
  .code{background:${BRAND.amber}}
  .code p{margin:0;font-size:13px;font-weight:700}
  .code div{margin-top:8px;font:700 22px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
  .code span{white-space:nowrap}
  .code span.long{white-space:normal}
  dl{margin:0;padding:8px 22px}
  dl div{display:flex;justify-content:space-between;gap:20px;padding:13px 0;border-bottom:1px solid ${BRAND.line}}
  dl div:last-child{border-bottom:0}
  dt{flex:0 0 auto;font-size:13px;color:${BRAND.muted}}
  dd{min-width:0;margin:0;font-size:14px;font-weight:700;text-align:right;overflow-wrap:anywhere}
  .foot{margin:8px 4px 0;font-size:12.5px;line-height:1.5;color:${BRAND.muted}}
  @media print{body{background:#fff}.bar{display:none}main{width:100%;max-width:460px;margin:0 auto}dl{border:1px solid ${BRAND.line}}}
</style>
</head>
<body>
<main>
 <div class="bar">
  <button type="button" class="btn" onclick="window.print()">Print</button>
  ${opts?.pdfUrl ? `<a class="btn go" href="${escapeHtml(opts.pdfUrl)}">Download PDF</a>` : ""}
 </div>
 <header class="tile top">
  <div class="name">${MARK_SVG}DataGrid</div>
  <p class="state">${escapeHtml(status.headline)}</p>
  <h1 class="amount">${escapeHtml(amount.slice(0, dot))}<small>${escapeHtml(amount.slice(dot))}</small></h1>
  <p class="soft">${escapeHtml(receiptAmountLabel(r.service, r.status, Boolean(r.transferIn)))}, ${escapeHtml(receiptDate(r.issuedAt))}</p>
  <p class="what">${escapeHtml(receiptSummary(r))}</p>
 </header>
 ${r.token ? `<section class="tile code"><p>Token or PIN, keep it private</p>${tokenHtml(r.token)}</section>` : ""}
 <dl class="tile">
  ${receiptRows(r, formatNaira)
    .map((row) => `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`)
    .join("\n  ")}
 </dl>
 <p class="foot">Need help with this order? Send us the reference. ${escapeHtml(ROOT_DOMAIN)}</p>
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

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
