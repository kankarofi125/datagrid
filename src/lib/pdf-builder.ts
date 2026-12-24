import { BRAND, BRAND_TONES, MARK, pdfRgb } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import { receiptFacts, type ReceiptData } from "@/lib/receipt";
import { receiptAmountLabel, receiptDate, receiptRows, receiptStatus, receiptSummary, tokenLines } from "@/lib/receipt-text";

const encoder = new TextEncoder();

function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function pdfAscii(input: string): string {
  // Standard PDF Type1 Helvetica uses WinAnsiEncoding — keep printable ASCII
  // so every PDF viewer renders cleanly without missing-glyph boxes.
  return input
    .replace(/₦/g, "NGN ")
    .replace(/[–—]/g, "-")
    .replace(/[·•]/g, " | ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfEscapeText(input: string): string {
  return pdfAscii(input)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatNgnAscii(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(n));
  return `${n < 0 ? "-" : ""}NGN ${formatted}`;
}

function assemblePdf(objects: Uint8Array[]): Uint8Array {
  const header = encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const chunks: Uint8Array[] = [header];
  const offsets: number[] = [0];
  let cursor = header.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    const open = encoder.encode(`${i + 1} 0 obj\n`);
    const close = encoder.encode("\nendobj\n");
    chunks.push(open, objects[i], close);
    cursor += open.length + objects[i].length + close.length;
  }

  const xrefStart = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  const trailer =
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\n` +
    `startxref\n${xrefStart}\n%%EOF\n`;

  chunks.push(encoder.encode(xrefLines.join("")), encoder.encode(trailer));
  return concatBytes(chunks);
}

/**
 * Wraps a high-DPI receipt JPEG into a valid single-page A4 PDF (595.28 x 841.89 pt).
 * Preserves full Unicode rendering (including ₦) from the browser's Retina canvas.
 */
export function buildImagePdf(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number,
  meta?: { title?: string; subject?: string }
): Uint8Array {
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 32;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / imgWidth, availH / imgHeight);
  const drawW = imgWidth * scale;
  const drawH = imgHeight * scale;
  const x = (pageW - drawW) / 2;
  const y = pageH - margin - drawH;

  const contentStr =
    `q\n` +
    `${pdfRgb(BRAND.canvas).map((c) => c.toFixed(3)).join(" ")} rg 0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)} re f\n` +
    `${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do\n` +
    `Q\n`;
  const contentBytes = encoder.encode(contentStr);

  const imgDict = encoder.encode(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  const imgEnd = encoder.encode("\nendstream");

  const obj1 = encoder.encode("<< /Type /Catalog /Pages 2 0 R >>");
  const obj2 = encoder.encode("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  const obj3 = encoder.encode(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  const obj4 = concatBytes([imgDict, jpegBytes, imgEnd]);
  const obj5 = concatBytes([
    encoder.encode(`<< /Length ${contentBytes.length} >>\nstream\n`),
    contentBytes,
    encoder.encode("\nendstream"),
  ]);
  const title = pdfEscapeText(meta?.title || "DataGrid Transaction Receipt");
  const subject = pdfEscapeText(meta?.subject || "Official Transaction Receipt");
  const obj6 = encoder.encode(
    `<< /Title (${title}) /Author (DataGrid) /Creator (DataGrid) /Subject (${subject}) >>`
  );

  return assemblePdf([obj1, obj2, obj3, obj4, obj5, obj6]);
}

type PdfFont = "F1" | "F2" | "F3";

/** AFM advance widths for ASCII 32-126, per 1000 units. */
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function textWidth(font: PdfFont, size: number, text: string): number {
  const ascii = pdfAscii(text);
  let units = 0;
  for (let i = 0; i < ascii.length; i++) {
    const c = ascii.charCodeAt(i) - 32;
    units +=
      font === "F3" ? 600 : (font === "F2" ? HELVETICA_BOLD : HELVETICA)[c] ?? 556;
  }
  return (units * size) / 1000;
}

/** Word wrap by measured width, breaking over-long words. */
function wrapText(text: string, font: PdfFont, size: number, maxW: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of pdfAscii(text).split(" ")) {
    const next = cur ? `${cur} ${word}` : word;
    if (textWidth(font, size, next) <= maxW) {
      cur = next;
      continue;
    }
    if (cur) lines.push(cur);
    cur = word;
    while (textWidth(font, size, cur) > maxW && cur.length > 1) {
      let cut = cur.length - 1;
      while (cut > 1 && textWidth(font, size, cur.slice(0, cut)) > maxW) cut--;
      lines.push(cur.slice(0, cut));
      cur = cur.slice(cut);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

const n = (v: number) => v.toFixed(2);
const fill = (hex: string) => `${pdfRgb(hex).map((c) => c.toFixed(3)).join(" ")} rg`;
const stroke = (hex: string) => `${pdfRgb(hex).map((c) => c.toFixed(3)).join(" ")} RG`;

/** Bezier approximation constant for a quarter circle. */
const K = 0.5523;

function roundedRect(x: number, y: number, w: number, h: number, r: number): string {
  const k = r * (1 - K);
  return [
    `${n(x + r)} ${n(y)} m`,
    `${n(x + w - r)} ${n(y)} l`,
    `${n(x + w - k)} ${n(y)} ${n(x + w)} ${n(y + k)} ${n(x + w)} ${n(y + r)} c`,
    `${n(x + w)} ${n(y + h - r)} l`,
    `${n(x + w)} ${n(y + h - k)} ${n(x + w - k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} c`,
    `${n(x + r)} ${n(y + h)} l`,
    `${n(x + k)} ${n(y + h)} ${n(x)} ${n(y + h - k)} ${n(x)} ${n(y + h - r)} c`,
    `${n(x)} ${n(y + r)} l`,
    `${n(x)} ${n(y + k)} ${n(x + k)} ${n(y)} ${n(x + r)} ${n(y)} c`,
    "h",
  ].join(" ");
}

/** The mark for a dark tile: three white squares and the lit one. */
function brandMarkOps(x: number, top: number, size: number): string {
  const s = size / MARK.size;
  return MARK.at
    .map(
      ([mx, my], i) =>
        `${fill(i === 3 ? BRAND.amber : BRAND.white)} ${roundedRect(x + mx * s, top - (my + MARK.square) * s, MARK.square * s, MARK.square * s, MARK.radius * s)} f`
    )
    .join("\n");
}

/**
 * The receipt as a one-page A4 PDF, drawn by the server without any package:
 * `/api/receipts/[orderRef]?format=pdf`. Its three tiles are those of the picture.
 */
export function buildVectorReceiptPdf(order: ReceiptData): Uint8Array {
  const r = receiptFacts(order);
  const pageW = 595.28;
  const pageH = 841.89;
  const tileW = 410;
  const tileX = (pageW - tileW) / 2;
  const left = tileX + 24;
  const right = tileX + tileW - 24;
  const innerW = right - left;
  const gap = 7;

  const status = receiptStatus(r.status);
  const ops: string[] = [`${fill(BRAND.canvas)} 0 0 ${n(pageW)} ${n(pageH)} re f`];
  const tile = (hex: string, top: number, h: number) =>
    ops.push(`${fill(hex)} ${roundedRect(tileX, top - h, tileW, h, 18)} f`);
  const text = (font: PdfFont, size: number, x: number, y: number, value: string, hex: string) =>
    ops.push(`BT /${font} ${n(size)} Tf ${fill(hex)} 1 0 0 1 ${n(x)} ${n(y)} Tm (${pdfEscapeText(value)}) Tj ET`);

  // What happened, how much, for whom
  let y = pageH - 44;
  const summary = wrapText(receiptSummary(r), "F2", 12, innerW);
  const topH = 178 + summary.length * 16;
  tile(BRAND.forest, y, topH);
  ops.push(brandMarkOps(left, y - 24, 24));
  text("F2", 15, left + 33, y - 41, "DataGrid", BRAND.white);
  text("F2", 12, left, y - 92, status.headline, BRAND_TONES[status.tone].onForest);
  const amount = formatNgnAscii(r.amount);
  text("F2", Math.min(36, (innerW * 36) / textWidth("F2", 36, amount)), left, y - 128, amount, BRAND.white);
  text(
    "F1",
    9.5,
    left,
    y - 146,
    `${receiptAmountLabel(r.service, r.status, Boolean(r.transferIn))}, ${receiptDate(r.issuedAt)}`,
    BRAND.mossLight
  );
  summary.forEach((line, i) => text("F2", 12, left, y - 170 - i * 16, line, BRAND.white));
  y -= topH + gap;

  // The token or PIN
  if (r.token) {
    const lines = tokenLines(r.token, (line) => textWidth("F3", 16, line) <= innerW).flatMap((line) =>
      wrapText(line, "F3", 16, innerW)
    );
    const h = 48 + lines.length * 21;
    tile(BRAND.amber, y, h);
    text("F2", 9.5, left, y - 24, "Token or PIN, keep it private", BRAND.ink);
    lines.forEach((line, i) => text("F3", 16, left, y - 47 - i * 21, line, BRAND.ink));
    y -= h + gap;
  }

  // The details
  const rows = receiptRows(r, formatNgnAscii).map((row) => ({
    ...row,
    lines: wrapText(row.value, "F2", 10, innerW - 120),
  }));
  const rowH = (lines: string[]) => 28 + (lines.length - 1) * 13;
  tile(BRAND.white, y, 12 + rows.reduce((h, row) => h + rowH(row.lines), 0));
  y -= 6;
  rows.forEach((row, i) => {
    if (i > 0) ops.push(`0.75 w ${stroke(BRAND.line)} ${n(left)} ${n(y)} m ${n(right)} ${n(y)} l S`);
    text("F1", 9.5, left, y - 17.5, row.label, BRAND.muted);
    row.lines.forEach((line, j) =>
      text("F2", 10, right - textWidth("F2", 10, line), y - 17.5 - j * 13, line, BRAND.ink)
    );
    y -= rowH(row.lines);
  });
  text("F1", 9, tileX + 4, y - 26, `Need help with this order? Send us the reference. ${ROOT_DOMAIN}`, BRAND.muted);

  const contentBytes = encoder.encode(ops.join("\n"));

  const obj1 = encoder.encode("<< /Type /Catalog /Pages 2 0 R >>");
  const obj2 = encoder.encode("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  const obj3 = encoder.encode(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>`
  );
  const obj4 = encoder.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const obj5 = encoder.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const obj6 = encoder.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>");
  const obj7 = concatBytes([
    encoder.encode(`<< /Length ${contentBytes.length} >>\nstream\n`),
    contentBytes,
    encoder.encode("\nendstream"),
  ]);
  const title = pdfEscapeText(`DataGrid Receipt ${r.orderRef}`);
  const obj8 = encoder.encode(
    `<< /Title (${title}) /Author (DataGrid) /Creator (DataGrid) /Subject (Official Transaction Receipt) >>`
  );

  return assemblePdf([obj1, obj2, obj3, obj4, obj5, obj6, obj7, obj8]);
}
