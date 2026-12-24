import { BRAND, BRAND_TONES, pdfRgb, type BrandTone } from "@/lib/brand-colors";
import { ROOT_DOMAIN } from "@/lib/domains";
import type { ReceiptData } from "@/lib/receipt";
import { faceValueOf, receiptAmountLabel, tokenLines, valueRows } from "@/lib/receipt-text";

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

function humanizeService(value: string): string {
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
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function statusDisplay(status: string): {
  label: string;
  headline: string;
  tone: BrandTone;
} {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "SUCCESS" || s === "COMPLETED") {
    return { label: "Completed", headline: "Transaction successful", tone: "success" };
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return { label: "Processing", headline: "Transaction processing", tone: "warning" };
  }
  if (s === "REFUNDED") {
    return { label: "Refunded", headline: "Transaction refunded", tone: "neutral" };
  }
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : "Updated",
    headline: "Transaction failed",
    tone: "danger",
  };
}

function formatWatDate(value: string | Date | null | undefined): string {
  if (!value) return "Issued instantly";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "Issued instantly";
  return (
    new Intl.DateTimeFormat("en-NG", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    }).format(d) + " WAT"
  );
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

/**
 * The iP mark as vector paths, in the 676-unit coordinates of
 * public/brand/datagrid-mark.svg (the matrix flips the y axis).
 */
function brandMarkOps(x: number, top: number, size: number): string {
  const s = size / 676;
  return [
    "q",
    `${s.toFixed(5)} 0 0 ${(-s).toFixed(5)} ${n(x)} ${n(top)} cm`,
    fill(BRAND.forest),
    "338 0 m 586 0 676 90 676 338 c 676 586 586 676 338 676 c 90 676 0 586 0 338 c 0 90 90 0 338 0 c h f",
    fill(BRAND.amber),
    "236.5 199.8 m 236.5 229.6 212.3 253.8 182.5 253.8 c 152.7 253.8 128.5 229.6 128.5 199.8 c 128.5 169.9 152.7 145.8 182.5 145.8 c 212.3 145.8 236.5 169.9 236.5 199.8 c h f",
    fill(BRAND.white),
    "139.3 351 m 139.3 327.1 158.6 307.8 182.5 307.8 c 206.3 307.8 225.7 327.1 225.7 351 c 225.7 489.2 l 225.7 513.1 206.3 532.4 182.5 532.4 c 158.6 532.4 139.3 513.1 139.3 489.2 c h f",
    "288.3 240.8 m 426.6 240.8 l 493.4 240.8 547.5 295 547.5 361.8 c 547.5 428.6 493.4 482.7 426.6 482.7 c 388.9 482.7 l 380.5 482.7 373.4 488.7 371.9 496.9 c 367.9 518.9 347.8 534.2 325.5 532.2 c 303.2 530.2 286.2 511.6 286.2 489.2 c 286.2 341.3 l 286.2 333.9 281.4 327.3 274.4 324.9 c 254.4 318.1 242.2 297.8 245.7 277 c 249.1 256.1 267.2 240.8 288.3 240.8 c h",
    "387.7 327.2 m 426.6 327.2 l 445.6 327.2 461.1 342.7 461.1 361.8 c 461.1 380.8 445.6 396.3 426.6 396.3 c 387.7 396.3 l 379.3 396.3 372.6 389.6 372.6 381.2 c 372.6 342.3 l 372.6 334 379.3 327.2 387.7 327.2 c h f*",
    "Q",
  ].join("\n");
}

/** Status glyphs on a 24-unit grid (y down). */
const STATUS_PATHS: Record<BrandTone, string> = {
  success: "5 12.5 m 9.5 17 l 19 7.5 l",
  warning: "12 6 m 12 12.5 l 16 15 l",
  danger: "7 7 m 17 17 l 17 7 m 7 17 l",
  neutral: "9 7 m 5 11 l 9 15 l 5 11 m 15 11 l 19 11 19 14 19 16 c 19 19 17 20 14 20 c",
};

/**
 * Pure server-compatible vector PDF 1.4 receipt for `/api/receipts/[orderRef]?format=pdf`.
 * Zero external packages, crisp vector lines, standard NGN formatting.
 */
export function buildVectorReceiptPdf(r: ReceiptData): Uint8Array {
  const pageW = 595.28;
  const pageH = 841.89;
  const cardW = 410;
  const cardX = (pageW - cardW) / 2;
  const mid = pageW / 2;
  const innerX = cardX + 30;
  const innerR = cardX + cardW - 30;
  const innerW = innerR - innerX;
  const topY = pageH - 44;

  const service = humanizeService(r.service);
  const issued = formatWatDate(r.deliveredAt || r.createdAt);
  const st = statusDisplay(r.status);
  const tone = BRAND_TONES[st.tone];
  const amountLabel = receiptAmountLabel(r.service, r.status, Boolean(r.transferIn));
  const amountText = formatNgnAscii(r.amount);
  const channel =
    r.channel ||
    (r.service.toUpperCase() === "WALLET_FUND"
      ? "Dedicated Virtual Account"
      : r.service.toUpperCase() === "WALLET_TRANSFER"
        ? "DataGrid Instant Transfer"
        : "DataGrid Wallet");

  const rows: [string, string][] = [
    ["Transaction reference", r.orderRef],
    ["Date & time", issued],
    ["Service category", service],
  ];
  if (r.meta?.planName) rows.push(["Product / package", r.meta.planName]);
  for (const row of valueRows(r.service, r.amount, faceValueOf(r.meta))) {
    rows.push([row.label, formatNgnAscii(row.naira)]);
  }
  if (r.transferIn) {
    rows.push(["Sender", r.transferIn.sender], ["Recipient", r.transferIn.recipient]);
  } else if (r.phone) {
    rows.push(["Recipient", r.phone]);
  }
  if (r.networkCode) rows.push(["Network / provider", r.networkCode]);
  if (r.meterNumber) rows.push(["Meter number", r.meterNumber]);
  if (r.smartCardNumber) rows.push(["Smart card / IUC", r.smartCardNumber]);
  if (r.customerName) rows.push(["Beneficiary / name", r.customerName]);
  if (r.payerName && !r.transferIn) rows.push(["Account holder", r.payerName]);
  rows.push(["Payment channel", channel]);
  rows.push(["Status", st.label]);

  const ops: string[] = [];
  const textAt = (
    font: PdfFont,
    size: number,
    x: number,
    y: number,
    text: string,
    hex: string = BRAND.forest
  ) => {
    ops.push(
      `BT /${font} ${n(size)} Tf ${fill(hex)} 1 0 0 1 ${n(x)} ${n(y)} Tm (${pdfEscapeText(text)}) Tj ET`
    );
  };
  const textRight = (
    font: PdfFont,
    size: number,
    y: number,
    text: string,
    hex?: string
  ) => textAt(font, size, innerR - textWidth(font, size, text), y, text, hex);
  const textCenter = (
    font: PdfFont,
    size: number,
    y: number,
    text: string,
    hex?: string
  ) => textAt(font, size, mid - textWidth(font, size, text) / 2, y, text, hex);
  const rule = (y: number) =>
    ops.push(`0.75 w ${stroke(BRAND.line)} ${n(innerX)} ${n(y)} m ${n(innerR)} ${n(y)} l S`);

  // Masthead
  let y = topY - 26;
  ops.push(brandMarkOps(innerX, y, 30));
  textAt("F2", 15, innerX + 39, y - 20, "DataGrid");
  textRight("F1", 9, y - 18, "Transaction receipt", BRAND.muted);

  // Status, amount, summary
  y -= 30 + 26;
  const cy = y - 22;
  ops.push(`${fill(tone.soft)} ${roundedRect(mid - 22, cy - 22, 44, 44, 22)} f`);
  ops.push(
    [
      "q",
      `1 0 0 -1 ${n(mid - 12)} ${n(cy + 12)} cm`,
      `2 w 1 J 1 j ${stroke(tone.text)}`,
      st.tone === "warning" ? `${roundedRect(3, 3, 18, 18, 9)} S` : "",
      `${STATUS_PATHS[st.tone]} S`,
      "Q",
    ].join("\n")
  );
  textCenter("F2", 11, cy - 40, st.headline, tone.text);
  const amountSize = Math.min(32, (innerW * 32) / textWidth("F2", 32, amountText));
  textCenter("F2", amountSize, cy - 76, amountText);
  textCenter("F1", 9, cy - 94, amountLabel, BRAND.muted);
  y = cy - 94;
  const summaryLine = r.transferIn
    ? `From ${r.transferIn.sender}`
    : [r.meta?.planName || service, r.phone || r.meterNumber || r.smartCardNumber]
        .filter(Boolean)
        .join(" | ");
  for (const part of wrapText(summaryLine, "F1", 10.5, innerW)) {
    y -= 17;
    textCenter("F1", 10.5, y, part);
  }

  // Ticket tear line with side notches
  y -= 24;
  const tearY = y;
  ops.push(`q 1 w [4 4] 0 d ${stroke(BRAND.line)} ${n(cardX + 18)} ${n(tearY)} m ${n(cardX + cardW - 18)} ${n(tearY)} l S Q`);
  y -= 10;

  // Detail rows
  for (let i = 0; i < rows.length; i++) {
    const [k, v] = rows[i];
    const isStatus = k === "Status";
    const font: PdfFont = k === "Transaction reference" ? "F3" : "F2";
    const size = font === "F3" ? 9 : 9.5;
    textAt("F1", 9.2, innerX, y - 17, k, BRAND.muted);
    const lines = wrapText(v, font, size, innerW - 120);
    lines.forEach((part, idx) =>
      textRight(font, size, y - 17 - idx * 12, part, isStatus ? tone.text : BRAND.forest)
    );
    y -= 27 + (lines.length - 1) * 12;
    if (i < rows.length - 1) rule(y);
  }

  // Token / PIN
  if (r.token) {
    const lines = tokenLines(
      r.token,
      (line) => textWidth("F3", 14, line) <= innerW - 32
    ).flatMap((line) => wrapText(line, "F3", 14, innerW - 32));
    const boxH = 42 + lines.length * 18;
    y -= 14;
    ops.push(`${fill(BRAND.forest)} ${roundedRect(innerX, y - boxH, innerW, boxH, 12)} f`);
    textAt("F1", 8.5, innerX + 16, y - 19, "Token / PIN (keep private)", BRAND.mossLight);
    lines.forEach((part, idx) =>
      textAt("F3", 14, innerX + 16, y - 40 - idx * 18, part, BRAND.white)
    );
    y -= boxH;
  }

  // Verification footer
  y -= 18;
  rule(y);
  textAt("F2", 9.5, innerX, y - 20, "Verified by DataGrid");
  textAt(
    "F1",
    8,
    innerX,
    y - 34,
    "Electronically generated record. No signature required.",
    BRAND.muted
  );
  textAt("F1", 8, innerX, y - 46, "Quote the reference for support.", BRAND.muted);
  textRight("F1", 8, y - 20, ROOT_DOMAIN, BRAND.muted);
  const cardBottomY = y - 66;

  // Page and ticket behind the content, then the tear notches on top.
  const background = [
    `${fill(BRAND.canvas)} 0 0 ${n(pageW)} ${n(pageH)} re f`,
    `${fill(BRAND.white)} 1 w ${stroke(BRAND.line)} ${roundedRect(cardX, cardBottomY, cardW, topY - cardBottomY, 18)} B`,
  ];
  // Each notch is a circle clipped to the ticket, leaving a half-moon cut.
  for (const cx of [cardX, cardX + cardW]) {
    ops.push(
      `q ${n(cx === cardX ? cx : cx - 11)} ${n(tearY - 11)} 11 22 re W n ` +
        `${fill(BRAND.canvas)} 1 w ${stroke(BRAND.line)} ${roundedRect(cx - 10, tearY - 10, 20, 20, 10)} B Q`
    );
  }

  const contentBytes = encoder.encode([...background, ...ops].join("\n"));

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
