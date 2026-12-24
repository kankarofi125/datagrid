import { barcode, barcodePath } from "@/lib/barcode";
import { BRAND, MARK, RECEIPT_TOPS, STAMP_SIGNS } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import {
  faceValueOf,
  receiptAmountLabel,
  receiptCells,
  receiptDate,
  receiptStatus,
  startsPinGroup,
  tokenChunks,
  type ReceiptCell,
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

const mark = (attrs: string, squares: string, last: string) =>
  `<svg ${attrs} viewBox="0 0 ${MARK.size} ${MARK.size}" aria-hidden="true">${MARK.at
    .map(
      ([x, y], i) =>
        `<rect x="${x}" y="${y}" width="${MARK.square}" height="${MARK.square}" rx="${MARK.radius}" fill="${i === 3 ? last : squares}"/>`
    )
    .join("")}</svg>`;

/** The squares the stub is torn along; as a picture they stay when a printer leaves backgrounds out. */
const TEAR_SVG = `<svg class="tear" viewBox="0 0 480 10" aria-hidden="true">${Array.from(
  { length: 25 },
  (_, i) => `<rect x="${i * 20 - 5}" width="10" height="10" rx="2.5"/>`
).join("")}</svg>`;

const cellsHtml = (lines: ReceiptCell[][]) =>
  `<dl>${lines
    .flatMap((line) =>
      line.map(
        (cell) =>
          `<div${line.length > 1 ? "" : ' class="whole"'}><dt>${escapeHtml(cell.label)}</dt><dd>${escapeHtml(cell.value)}</dd></div>`
      )
    )
    .join("")}</dl>`;

/** A receipt as a web page of its own, with buttons to print it and save it as a PDF. */
export function receiptHtml(order: ReceiptData, opts?: { autoPrint?: boolean; pdfUrl?: string }) {
  const r = receiptFacts(order);
  const status = receiptStatus(r.status);
  const top = RECEIPT_TOPS[status.tone];
  const cells = receiptCells(r, formatNaira);
  const code = barcode(r.orderRef);
  const amount = formatNaira(r.amount);
  const dot = amount.lastIndexOf(".");
  const codes = r.token ? tokenChunks(r.token).length : 0;
  // A list of PINs is printed smaller, so the stub stays on the same sheet.
  const printed = Math.min(1, 20 / (codes + 14)).toFixed(2);
  const size = amount.length > 21 ? 27 : amount.length > 15 ? 36 : 50;

  return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>DataGrid receipt ${escapeHtml(r.orderRef)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:${BRAND.canvas};color:${BRAND.ink};font-family:Archivo,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  main{width:min(100% - 24px,480px);margin:16px auto 32px}
  .bar{display:flex;gap:8px;margin-bottom:12px}
  .btn{flex:1;display:grid;place-items:center;height:48px;border:0;border-radius:14px;background:${BRAND.white};color:${BRAND.ink};font-family:inherit;font-size:15px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer}
  .btn.go{background:${BRAND.amber}}
  .ticket{overflow:hidden;border-radius:24px;background:${BRAND.white}}
  .ticket>*{padding:24px 26px}
  .top{position:relative;overflow:hidden;background:${top.tile};color:${top.ink}}
  .top>*{position:relative}
  .top .squares{position:absolute;right:-48px;bottom:-48px;width:240px}
  .name{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:700;letter-spacing:-.03em}
  .name small{margin-left:auto;font-size:13px;font-weight:500;letter-spacing:0;color:${top.quiet}}
  .state{display:flex;align-items:center;gap:12px;margin-top:32px}
  .state svg{flex:none;width:44px;height:44px;padding:7px;border-radius:13px;background:${top.stamp};stroke:${top.sign};fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
  .state p{margin:0;font-size:18px;font-weight:700;letter-spacing:-.02em;color:${top.state}}
  .state p+p{margin-top:3px;font-size:13px;font-weight:500;letter-spacing:0}
  .state p+p,.soft,.top dt{color:${top.quiet}}
  .amount{margin:20px 0 0;font-size:${size}px;font-weight:700;letter-spacing:-.035em;line-height:1.05;white-space:nowrap}
  .amount small{font-size:.55em;color:${top.quiet}}
  .soft{margin:4px 0 18px;padding-bottom:18px;border-bottom:1px solid ${top.line};font-size:13px}
  .code{background:${BRAND.amber}}
  .code p{margin:0;font-size:13px;font-weight:700}
  .code div{margin-top:8px;font:700 24px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
  .list div{font-size:17px}
  .code div+div{margin-top:0}
  .code div.next{margin-top:14px}
  .code span{white-space:nowrap}
  .code span.long{white-space:normal}
  dl{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:0}
  dl div{min-width:0}
  .whole{grid-column:1/-1}
  dt{font-size:12.5px;color:${BRAND.muted}}
  dd{margin:3px 0 0;font-size:15px;font-weight:700;line-height:1.3;overflow-wrap:anywhere}
  .stub{position:relative;break-inside:avoid}
  .tear{position:absolute;left:0;top:-5px;width:100%;overflow:hidden;fill:${BRAND.canvas}}
  .bars{display:block;width:100%;height:76px;fill:${BRAND.ink}}
  .ref{margin:12px 0 0;font:700 17px/1.3 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.04em;overflow-wrap:anywhere}
  .foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 16px;margin:6px 0 0;font-size:12.5px;line-height:1.5;color:${BRAND.muted}}
  .foot b{color:${BRAND.ink}}
  @media print{@page{margin:10mm}body{background:#fff}.bar{display:none}main{margin:0 auto;zoom:${printed}}.ticket{border:1px solid ${BRAND.line}}}
</style>
</head>
<body>
<main>
 <div class="bar">
  <button type="button" class="btn" onclick="window.print()">Print</button>
  ${opts?.pdfUrl ? `<a class="btn go" href="${escapeHtml(opts.pdfUrl)}">Download PDF</a>` : ""}
 </div>
 <article class="ticket">
 <header class="top">
  ${top.squares ? mark('class="squares"', top.squares, top.squares) : ""}
  <div class="name">${mark('width="30" height="30"', top.ink === BRAND.white ? BRAND.white : BRAND.forest, BRAND.amber)}DataGrid<small>Receipt</small></div>
  <div class="state"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAMP_SIGNS[status.tone]}"/></svg><div><p>${escapeHtml(status.headline)}</p><p>${escapeHtml(receiptDate(r.issuedAt))}</p></div></div>
  <h1 class="amount">${escapeHtml(amount.slice(0, dot))}<small>${escapeHtml(amount.slice(dot))}</small></h1>
  <p class="soft">${escapeHtml(receiptAmountLabel(r.service, r.status, Boolean(r.transferIn)))}</p>
  ${cellsHtml(cells.top)}
 </header>
 ${r.token ? `<section class="code${codes > 1 ? " list" : ""}"><p>Token or PIN, keep it private</p>${tokenHtml(r.token)}</section>` : ""}
 <section>${cellsHtml(cells.lines)}</section>
 <footer class="stub">
  ${TEAR_SVG}
  ${code ? `<svg class="bars" viewBox="0 0 ${code.width} 40" preserveAspectRatio="none" role="img" aria-label="Barcode of ${escapeHtml(r.orderRef)}"><path d="${barcodePath(code, 40)}"/></svg>` : ""}
  <p class="ref">${escapeHtml(r.orderRef)}</p>
  <p class="foot"><span>Need help? Send us this receipt.</span><b>${escapeHtml(ROOT_DOMAIN)}</b></p>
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
      (chunks, i) =>
        `<div${startsPinGroup(chunks[0] ?? "", i) ? ' class="next"' : ""}>${chunks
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
