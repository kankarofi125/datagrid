"use client";

import { BRAND, BRAND_TONES, MARK } from "@/lib/brand-colors";
import { loadCanvasFonts } from "@/lib/canvas-fonts";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import { buildImagePdf } from "@/lib/pdf-builder";
import {
  receiptAmountLabel,
  receiptDate,
  receiptRows,
  receiptServiceName,
  receiptStatus,
  receiptSummary,
  tokenLines,
  type ReceiptFacts,
} from "@/lib/receipt-text";

function safeFileStem(orderRef: string): string {
  const clean = (orderRef || "receipt").replace(/[^\w.-]/g, "");
  return `DataGrid-Receipt-${clean || "tx"}`;
}

/** Loads the fonts early, so a picture is ready in time for the phone's share sheet. */
export function preloadReceiptAssets(): void {
  void loadCanvasFonts();
}

/** The mark for a dark tile: three white squares and the lit one. */
export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const s = size / MARK.size;
  MARK.at.forEach(([mx, my], i) => {
    roundedRectPath(ctx, x + mx * s, y + my * s, MARK.square * s, MARK.square * s, MARK.radius * s);
    ctx.fillStyle = i === 3 ? BRAND.amber : BRAND.white;
    ctx.fill();
  });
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

/** The receipt as a picture, 1080 wide: what happened, the token if there is one, the details. */
export async function renderReceiptCanvas(r: ReceiptFacts): Promise<HTMLCanvasElement> {
  const W = 1080;
  const pad = 32;
  const gap = 16;
  const tileW = W - pad * 2;
  const left = pad + 52;
  const right = W - pad - 52;
  const innerW = right - left;
  const rowH = 74;
  const topH = 500;

  const status = receiptStatus(r.status);
  const rows = receiptRows(r, formatNaira);
  const fonts = await loadCanvasFonts();
  let cut = "";
  const sans = (weight: number, size: number) => `${weight} ${cut}${size}px ${fonts.sans}`;
  const code = (size: number) => `700 ${size}px ${fonts.code}`;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  /** The wide cut of titles and amounts, where the browser can draw it. */
  const wide = (on: boolean) => {
    cut = on ? "expanded " : "";
    ctx.letterSpacing = on ? "-0.03em" : "0em";
  };

  ctx.font = code(46);
  const token = r.token ? tokenLines(r.token, (line) => ctx.measureText(line).width <= innerW) : [];
  const tokenH = token.length ? 116 + token.length * 62 : 0;
  const rowsH = rows.length * rowH + 24;

  canvas.width = W;
  canvas.height = pad + topH + gap + (tokenH ? tokenH + gap : 0) + rowsH + 96;
  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, W, canvas.height);

  const tile = (color: string, y: number, h: number) => {
    roundedRectPath(ctx, pad, y, tileW, h, 52);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const text = (font: string, color: string, value: string, x: number, y: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };

  // What happened, how much, for whom
  let y = pad;
  tile(BRAND.forest, y, topH);
  drawMark(ctx, left, y + 48, 60);
  wide(true);
  text(sans(700, 38), BRAND.white, "DataGrid", left + 80, y + 91);
  text(sans(700, 34), BRAND_TONES[status.tone].onForest, status.headline, left, y + 226);
  const amount = formatNaira(r.amount);
  const dot = amount.lastIndexOf(".");
  const size = fitFontSize(ctx, amount, innerW, (s) => sans(700, s), 112, 48);
  text(sans(700, size), BRAND.white, amount.slice(0, dot), left, y + 334);
  const wholeW = ctx.measureText(amount.slice(0, dot)).width;
  text(sans(700, Math.round(size * 0.55)), BRAND.mossLight, amount.slice(dot), left + wholeW, y + 334);
  wide(false);
  text(
    sans(500, 27),
    BRAND.mossLight,
    `${receiptAmountLabel(r.service, r.status, Boolean(r.transferIn))}, ${receiptDate(r.issuedAt)}`,
    left,
    y + 382
  );
  const summary = receiptSummary(r);
  text(sans(700, fitFontSize(ctx, summary, innerW, (s) => sans(700, s), 32, 20)), BRAND.white, summary, left, y + 448);
  y += topH + gap;

  // The token or PIN
  if (tokenH) {
    tile(BRAND.amber, y, tokenH);
    text(sans(700, 27), BRAND.ink, `${r.tokenLabel || "Token or PIN"}, keep it private`, left, y + 62);
    token.forEach((line, i) => {
      // Shrinks only a single group that is wider than the tile.
      const fit = fitFontSize(ctx, line, innerW, code, 46, 20);
      text(code(fit), BRAND.ink, line, left, y + 130 + i * 62);
    });
    y += tokenH + gap;
  }

  // The details
  tile(BRAND.white, y, rowsH);
  y += 12;
  ctx.textBaseline = "middle";
  rows.forEach((row, i) => {
    if (i > 0) {
      ctx.fillStyle = BRAND.line;
      ctx.fillRect(left, y - 1, innerW, 2);
    }
    ctx.textAlign = "left";
    text(sans(500, 26), BRAND.muted, row.label, left, y + rowH / 2);
    ctx.textAlign = "right";
    ctx.font = sans(700, 27);
    const lines = wrapCanvasLines(ctx, row.value, innerW * 0.64);
    lines.forEach((line, j) =>
      text(sans(700, 27), BRAND.ink, line, right, y + rowH / 2 + (j - (lines.length - 1) / 2) * 30)
    );
    y += rowH;
  });

  ctx.textAlign = "left";
  text(
    sans(500, 24),
    BRAND.muted,
    `Need help with this order? Send us the reference. ${ROOT_DOMAIN}`,
    pad + 8,
    y + 58
  );
  return canvas;
}

export async function renderReceiptPngBlob(r: ReceiptFacts): Promise<Blob> {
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

export async function renderReceiptPdfBlob(r: ReceiptFacts): Promise<Blob> {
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
    subject: `${receiptServiceName(r.service)} — ${formatNaira(r.amount)}`,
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
  r: ReceiptFacts,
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
  r: ReceiptFacts,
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

// Names used by ReceiptCard and AdminReceiptActions.
export {
  receiptServiceName as humanizeReceiptService,
  receiptStatus as resolveReceiptStatus,
  receiptChannel as resolveReceiptChannel,
  receiptDate as formatReceiptIssuedAt,
  type ReceiptFacts as ReceiptExportInput,
} from "@/lib/receipt-text";
