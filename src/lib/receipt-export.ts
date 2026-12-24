"use client";

import brandMark from "@/img/datagrid-mark.png";
import { BRAND, BRAND_TONES, type BrandTone } from "@/lib/brand-colors";
import { loadCanvasFonts } from "@/lib/canvas-fonts";
import {
  faceValueOf,
  receiptAmountLabel,
  tokenLines,
  valueRows,
  type TransferIn,
} from "@/lib/receipt-text";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { buildImagePdf } from "@/lib/pdf-builder";
import type { ReceiptData } from "@/lib/receipt";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNigeriaDateTime } from "@/lib/time";

export type ReceiptExportInput = {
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
  tokenLabel?: string | null;
  planName?: string | null;
  /** Airtime or electricity delivered, when that is not what was paid. */
  faceValue?: number | null;
  issuedAt?: string | Date | null;
};

export function humanizeReceiptService(value: string): string {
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

export function resolveReceiptStatus(status: string): {
  label: string;
  headline: string;
  tone: BrandTone;
  pillBg: string;
  pillText: string;
  pillBorder: string;
  dot: string;
} {
  const s = (status || "").toUpperCase();
  const toned = (label: string, headline: string, tone: BrandTone) => ({
    label,
    headline,
    tone,
    pillBg: BRAND_TONES[tone].soft,
    pillText: BRAND_TONES[tone].text,
    pillBorder: BRAND_TONES[tone].line,
    dot: BRAND_TONES[tone].text,
  });
  if (s === "DELIVERED" || s === "COMPLETED" || s === "SUCCESS") {
    return toned("Completed", "Transaction successful", "success");
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return toned("Processing", "Transaction processing", "warning");
  }
  if (s === "REFUNDED") {
    return toned("Refunded", "Transaction refunded", "neutral");
  }
  return toned(
    s ? s.charAt(0) + s.slice(1).toLowerCase() : "Failed",
    "Transaction failed",
    "danger"
  );
}

export function resolveReceiptChannel(r: ReceiptExportInput): string {
  if (r.channel) return r.channel;
  const s = (r.service || "").toUpperCase();
  if (s === "WALLET_FUND") return "Dedicated Virtual Account";
  if (s === "WALLET_TRANSFER") return "DataGrid Instant Transfer";
  if (s === "COMMISSION_PAYOUT") return "Commission Balance";
  return "DataGrid Wallet";
}

export function formatReceiptIssuedAt(value: string | Date | null | undefined): string {
  if (!value) return "Issued instantly";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "Issued instantly";
  return `${formatNigeriaDateTime(d)} WAT`;
}

function safeFileStem(orderRef: string): string {
  const clean = (orderRef || "receipt").replace(/[^\w.-]/g, "");
  return `DataGrid-Receipt-${clean || "tx"}`;
}

/** Deterministic bar sequence from orderRef for authenticity micro-barcode. */
export function buildBarcodeWeights(orderRef: string, count = 28): number[] {
  let hash = 2166136261;
  for (let i = 0; i < orderRef.length; i++) {
    hash ^= orderRef.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    bars.push(1 + (Math.abs(hash) % 3));
  }
  return bars;
}

let cachedBrandLogo: Promise<HTMLImageElement | null> | null = null;

function loadBrandLogo(): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedBrandLogo) return cachedBrandLogo;
  cachedBrandLogo = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      cachedBrandLogo = null;
      resolve(null);
    };
    img.src = brandMark.src;
  });
  return cachedBrandLogo;
}

/** Pre-decodes the brand mark so Canvas PNG/PDF export finishes quickly inside a share gesture. */
export function preloadReceiptAssets(): void {
  void loadBrandLogo();
  void loadCanvasFonts();
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else if (!line) {
      lines.push(word);
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

/** Status glyph centred on (x, y), drawn as strokes so no font is involved. */
function drawStatusIcon(
  ctx: CanvasRenderingContext2D,
  tone: BrandTone,
  x: number,
  y: number
) {
  ctx.save();
  ctx.translate(x - 30, y - 30);
  ctx.scale(2.5, 2.5);
  ctx.strokeStyle = BRAND_TONES[tone].text;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const paths: Record<BrandTone, string> = {
    success: "M5 12.5l4.5 4.5L19 7.5",
    warning: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7.5V12l3 2",
    danger: "M7 7l10 10M17 7L7 17",
    neutral: "M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2",
  };
  ctx.stroke(new Path2D(paths[tone]));
  ctx.restore();
}

/** Largest font size (down to `min`) at which `text` fits `maxWidth`. */
function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: (size: number) => string,
  size: number,
  min: number
): number {
  let s = size;
  ctx.font = font(s);
  while (s > min && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = font(s);
  }
  return s;
}

/**
 * Renders the DataGrid receipt ticket onto a 1080px-wide canvas for PNG and
 * PDF sharing.
 */
export async function renderReceiptCanvas(
  r: ReceiptExportInput
): Promise<HTMLCanvasElement> {
  const W = 1080;
  const pad = 56;
  const cardW = W - pad * 2;
  const innerX = pad + 60;
  const innerR = pad + cardW - 60;
  const innerW = innerR - innerX;

  const st = resolveReceiptStatus(r.status);
  const service = humanizeReceiptService(r.service);
  const issued = formatReceiptIssuedAt(r.issuedAt);
  const channel = resolveReceiptChannel(r);
  const amountLabel = receiptAmountLabel(r.service, r.status, Boolean(r.transferIn));

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Transaction reference", value: r.orderRef, mono: true },
    { label: "Date & time", value: issued, mono: true },
    { label: "Service category", value: service },
  ];
  if (r.planName) rows.push({ label: "Product / package", value: r.planName });
  for (const row of valueRows(r.service, r.amount, r.faceValue)) {
    rows.push({ label: row.label, value: formatNaira(row.naira), mono: true });
  }
  if (r.transferIn) {
    rows.push({ label: "Sender", value: r.transferIn.sender });
    rows.push({ label: "Recipient", value: r.transferIn.recipient });
  } else if (r.phone) {
    rows.push({ label: "Recipient", value: formatPhoneDisplay(r.phone), mono: true });
  }
  if (r.networkCode) rows.push({ label: "Network / provider", value: r.networkCode });
  if (r.meterNumber) rows.push({ label: "Meter number", value: r.meterNumber, mono: true });
  if (r.smartCardNumber) rows.push({ label: "Smart card / IUC", value: r.smartCardNumber, mono: true });
  if (r.customerName) rows.push({ label: "Beneficiary / customer", value: r.customerName });
  if (r.payerName && !r.transferIn) rows.push({ label: "Account holder", value: r.payerName });
  rows.push({ label: "Payment channel", value: channel });
  rows.push({ label: "Status", value: st.label, highlight: true });

  const [fonts, logoImg] = await Promise.all([loadCanvasFonts(), loadBrandLogo()]);
  const sans = (w: number, s: number) => `${w} ${s}px ${fonts.sans}`;
  const num = (w: number, s: number) => `${w} ${s}px ${fonts.num}`;

  const headerH = 156;
  const heroH = 380;
  const tearH = 48;
  const rowH = 68;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  const tokenFont = `600 36px ${fonts.code}`;
  ctx.font = tokenFont;
  const tokenText = r.token
    ? tokenLines(r.token, (line) => ctx.measureText(line).width <= innerW - 64)
    : [];
  const tokenBoxH = 98 + tokenText.length * 52;
  const tokenBlockH = r.token ? tokenBoxH + 38 : 0;
  const footH = 168;
  const cardH = headerH + heroH + tearH + rows.length * rowH + tokenBlockH + footH;
  const H = cardH + pad * 2;

  canvas.width = W;
  canvas.height = H;

  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.shadowColor = "rgba(12, 27, 46, 0.10)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundedRectPath(ctx, pad, pad, cardW, cardH, 40);
  ctx.fillStyle = BRAND.white;
  ctx.fill();
  ctx.restore();
  roundedRectPath(ctx, pad, pad, cardW, cardH, 40);
  ctx.lineWidth = 2;
  ctx.strokeStyle = BRAND.line;
  ctx.stroke();

  const rule = (ruleY: number) => {
    ctx.strokeStyle = BRAND.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX, ruleY);
    ctx.lineTo(innerR, ruleY);
    ctx.stroke();
  };

  // Masthead
  let y = pad + 52;
  if (logoImg) ctx.drawImage(logoImg, innerX, y, 72, 72);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = BRAND.forest;
  ctx.font = sans(700, 34);
  ctx.fillText("DataGrid", innerX + 92, y + 37);
  ctx.textAlign = "right";
  ctx.fillStyle = BRAND.muted;
  ctx.font = sans(500, 22);
  ctx.fillText("Transaction receipt", innerR, y + 37);

  // Status, amount, summary
  y = pad + headerH;
  const mid = W / 2;
  ctx.textAlign = "center";
  ctx.beginPath();
  ctx.arc(mid, y + 66, 52, 0, Math.PI * 2);
  ctx.fillStyle = st.pillBg;
  ctx.fill();
  drawStatusIcon(ctx, st.tone, mid, y + 66);

  ctx.fillStyle = st.pillText;
  ctx.font = sans(600, 27);
  ctx.fillText(st.headline, mid, y + 154);

  const formattedAmount = formatNaira(r.amount);
  const dotIdx = formattedAmount.lastIndexOf(".");
  const whole = dotIdx > 0 ? formattedAmount.slice(0, dotIdx) : formattedAmount;
  const frac = dotIdx > 0 ? formattedAmount.slice(dotIdx) : "";
  const amtSize = fitFontSize(ctx, formattedAmount, innerW, (s) => num(700, s), 84, 44);
  ctx.font = num(700, amtSize);
  const wholeW = ctx.measureText(whole).width;
  const fracFont = num(600, Math.round(amtSize * 0.6));
  ctx.font = fracFont;
  const fracW = frac ? ctx.measureText(frac).width : 0;
  const amtX = mid - (wholeW + fracW) / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = BRAND.forest;
  ctx.font = num(700, amtSize);
  ctx.fillText(whole, amtX, y + 254);
  if (frac) {
    ctx.fillStyle = BRAND.muted;
    ctx.font = fracFont;
    ctx.fillText(frac, amtX + wholeW, y + 254);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = BRAND.muted;
  ctx.font = sans(500, 22);
  ctx.fillText(amountLabel, mid, y + 298);

  const summary = r.transferIn
    ? `From ${r.transferIn.sender}`
    : [
        r.planName || service,
        r.phone ? formatPhoneDisplay(r.phone) : r.meterNumber || r.smartCardNumber || "",
      ]
        .filter(Boolean)
        .join("  ·  ");
  ctx.fillStyle = BRAND.forest;
  fitFontSize(ctx, summary, innerW, (s) => sans(500, s), 26, 18);
  ctx.fillText(summary, mid, y + 346);

  // Ticket tear line with side notches
  y += heroH;
  const tearY = y + tearH / 2;
  for (const [cx, from, to] of [
    [pad, -Math.PI / 2, Math.PI / 2],
    [pad + cardW, Math.PI / 2, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, tearY, 24, from, to);
    ctx.fillStyle = BRAND.canvas;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = BRAND.line;
    ctx.stroke();
  }
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pad + 44, tearY);
  ctx.lineTo(pad + cardW - 44, tearY);
  ctx.stroke();
  ctx.restore();

  // Detail rows
  y += tearH;
  ctx.textBaseline = "middle";
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowMidY = y + rowH / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = BRAND.muted;
    ctx.font = sans(500, 22);
    ctx.fillText(row.label, innerX, rowMidY);

    ctx.textAlign = "right";
    ctx.font = row.mono ? num(600, 24) : sans(600, 23);
    ctx.fillStyle = row.highlight ? st.pillText : BRAND.forest;

    const lines = wrapCanvasLines(ctx, row.value, innerW * 0.6);
    if (lines.length === 1) {
      ctx.fillText(lines[0], innerR, rowMidY);
    } else {
      ctx.fillText(lines[0], innerR, rowMidY - 14);
      ctx.fillText(lines[1], innerR, rowMidY + 14);
    }

    y += rowH;
    if (i < rows.length - 1) rule(y);
  }

  // Token / PIN (electricity and exam pins)
  if (r.token) {
    y += 24;
    roundedRectPath(ctx, innerX, y, innerW, tokenBoxH, 24);
    ctx.fillStyle = BRAND.forest;
    ctx.fill();

    ctx.textAlign = "left";
    ctx.fillStyle = BRAND.mossLight;
    ctx.font = sans(500, 21);
    ctx.fillText(`${r.tokenLabel || "Token / PIN"} · keep private`, innerX + 32, y + 46);

    ctx.fillStyle = BRAND.white;
    tokenText.forEach((line, idx) => {
      // Shrinks only a single group that is wider than the box.
      fitFontSize(ctx, line, innerW - 64, (s) => `600 ${s}px ${fonts.code}`, 36, 18);
      ctx.fillText(line, innerX + 32, y + 102 + idx * 52);
    });
    y += tokenBlockH - 24;
  }

  // Verification footer and barcode
  y += 24;
  rule(y);
  ctx.textAlign = "left";
  ctx.fillStyle = BRAND.forest;
  ctx.font = sans(600, 23);
  ctx.fillText("Verified by DataGrid", innerX, y + 40);
  ctx.fillStyle = BRAND.muted;
  ctx.font = sans(500, 18);
  ctx.fillText(
    `Electronically generated record · ${ROOT_DOMAIN}`,
    innerX,
    y + 76
  );
  ctx.fillText("Quote the reference for support", innerX, y + 104);

  const bars = buildBarcodeWeights(r.orderRef, 26);
  const totalUnits = bars.reduce((a, b) => a + b + 1.2, 0);
  // The block is as wide as the full reference printed under it.
  ctx.font = num(600, 18);
  const barsW = Math.max(190, ctx.measureText(r.orderRef).width);
  const unitW = barsW / totalUnits;
  let bx = innerR - barsW;
  ctx.fillStyle = BRAND.forest;
  for (const w of bars) {
    ctx.fillRect(bx, y + 30, w * unitW, 48);
    bx += (w + 1.2) * unitW;
  }
  ctx.textAlign = "right";
  ctx.fillStyle = BRAND.muted;
  ctx.font = num(600, 18);
  ctx.fillText(r.orderRef, innerR, y + 102);
  ctx.textBaseline = "alphabetic";

  return canvas;
}

export async function renderReceiptPngBlob(r: ReceiptExportInput): Promise<Blob> {
  const canvas = await renderReceiptCanvas(r);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not export PNG"));
      },
      "image/png",
      1
    );
  });
}

export async function renderReceiptPdfBlob(r: ReceiptExportInput): Promise<Blob> {
  const canvas = await renderReceiptCanvas(r);
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode receipt image"));
      },
      "image/jpeg",
      0.95
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildImagePdf(jpegBytes, canvas.width, canvas.height, {
    title: `DataGrid Receipt ${r.orderRef}`,
    subject: `${humanizeReceiptService(r.service)} — ${formatNaira(r.amount)}`,
  });
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return new Blob([copy.buffer], { type: "application/pdf" });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadReceiptFile(
  r: ReceiptExportInput,
  format: "image" | "pdf"
): Promise<string> {
  const stem = safeFileStem(r.orderRef);
  if (format === "image") {
    const blob = await renderReceiptPngBlob(r);
    const filename = `${stem}.png`;
    downloadBlob(blob, filename);
    return filename;
  }
  const blob = await renderReceiptPdfBlob(r);
  const filename = `${stem}.pdf`;
  downloadBlob(blob, filename);
  return filename;
}

/**
 * Shares strictly the generated PNG image or PDF file (never plain text).
 * Uses the native OS share sheet (WhatsApp, Email, Telegram, X, etc.) when file
 * sharing is supported, and falls back to downloading the PNG/PDF file directly.
 */
export async function shareReceiptFile(
  r: ReceiptExportInput,
  format: "image" | "pdf"
): Promise<{ outcome: "shared" | "downloaded" | "cancelled"; filename: string }> {
  const stem = safeFileStem(r.orderRef);
  const isPdf = format === "pdf";
  const filename = isPdf ? `${stem}.pdf` : `${stem}.png`;
  const mime = isPdf ? "application/pdf" : "image/png";
  const blob = isPdf
    ? await renderReceiptPdfBlob(r)
    : await renderReceiptPngBlob(r);

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], filename, { type: mime });
      const fileShareData: ShareData = { files: [file] };
      const canShareFiles =
        typeof navigator.canShare === "function"
          ? navigator.canShare(fileShareData)
          : true;
      if (canShareFiles) {
        await navigator.share(fileShareData);
        return { outcome: "shared", filename };
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return { outcome: "cancelled", filename };
      }
    }
  }

  downloadBlob(blob, filename);
  return { outcome: "downloaded", filename };
}

export function toReceiptExportInput(r: ReceiptData): ReceiptExportInput {
  return {
    orderRef: r.orderRef,
    service: r.service,
    status: r.status,
    amount: r.amount,
    phone: r.phone,
    networkCode: r.networkCode,
    meterNumber: r.meterNumber,
    smartCardNumber: r.smartCardNumber,
    customerName: r.customerName,
    payerName: r.payerName,
    transferIn: r.transferIn,
    channel: r.channel,
    token: r.token,
    planName: r.meta?.planName,
    faceValue: faceValueOf(r.meta),
    issuedAt: r.deliveredAt || r.createdAt,
  };
}
