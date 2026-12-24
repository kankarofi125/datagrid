"use client";

import { barcode } from "@/lib/barcode";
import { BRAND, MARK, RECEIPT_TOPS, STAMP_SIGNS } from "@/lib/brand-colors";
import { loadCanvasFonts } from "@/lib/canvas-fonts";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNaira } from "@/lib/money";
import { buildImagePdf } from "@/lib/pdf-builder";
import {
  receiptAmountLabel,
  receiptCells,
  receiptDate,
  receiptServiceName,
  receiptStatus,
  startsPinGroup,
  tokenChunks,
  tokenLines,
  type ReceiptCell,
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

/** The mark: three squares, white for a dark tile, and the lit one. */
export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, squares: string = BRAND.white) {
  const s = size / MARK.size;
  MARK.at.forEach(([mx, my], i) => {
    roundedRectPath(ctx, x + mx * s, y + my * s, MARK.square * s, MARK.square * s, MARK.radius * s);
    ctx.fillStyle = i === 3 ? BRAND.amber : squares;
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

/**
 * The receipt as a picture: one ticket, the same as on the page (components/buy/ReceiptCard).
 * Its margins are such that the barcode, 4 pixels a module, runs from edge to edge of the
 * text: whole pixels, so it still scans after a chat app has shrunk the picture.
 */
export async function renderReceiptCanvas(r: ReceiptFacts): Promise<HTMLCanvasElement> {
  const W = 1120;
  const pad = 32;
  const ticketW = W - pad * 2;
  const left = pad + 62;
  const right = W - left;
  const innerW = right - left;
  const half = (innerW - 32) / 2;

  const status = receiptStatus(r.status);
  const top = RECEIPT_TOPS[status.tone];
  const cells = receiptCells(r, formatNaira);
  const code = barcode(r.orderRef);
  const fonts = await loadCanvasFonts();
  let cut = "";
  const sans = (weight: number, size: number) => `${weight} ${cut}${size}px ${fonts.sans}`;
  const mono = (size: number) => `700 ${size}px ${fonts.code}`;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  /** The wide cut of titles and amounts, where the browser can draw it. */
  const wide = (on: boolean) => {
    cut = on ? "expanded " : "";
    ctx.letterSpacing = on ? "-0.03em" : "0em";
  };

  /** Lines of cells with their words already broken, and how high they are together. */
  const measure = (lines: ReceiptCell[][], size: number) => {
    ctx.font = sans(700, size);
    const rows = lines.map((line) => {
      const placed = line.map((cell) => ({
        label: cell.label,
        words: wrapCanvasLines(ctx, cell.value, line.length > 1 ? half : innerW),
      }));
      return { placed, h: 40 + Math.max(...placed.map((c) => c.words.length)) * (size + 8) };
    });
    return { rows, size, h: rows.reduce((h, row) => h + row.h, 0) + (rows.length - 1) * 30 };
  };
  const topCells = measure(cells.top, 34);
  const facts = measure(cells.lines, 31);
  // One code is read out digit by digit; several PINs are a list.
  const [codeSize, codeH] = r.token && tokenChunks(r.token).length > 1 ? [36, 50] : [50, 66];
  ctx.font = mono(codeSize);
  const token = r.token ? tokenLines(r.token, (line) => ctx.measureText(line).width <= innerW) : [];

  const topH = 506 + topCells.h + 48;
  const groups = token.map((_, i) => token.slice(0, i + 1).filter(startsPinGroup).length);
  const tokenH = token.length ? 130 + token.length * codeH + groups.at(-1)! * 24 : 0;
  const factsH = 52 + facts.h + 60;
  const barsH = code ? 176 : 0;
  const stubH = 64 + barsH + 146;
  const ticketH = topH + tokenH + factsH + stubH;

  canvas.width = W;
  canvas.height = pad * 2 + ticketH;
  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, W, canvas.height);
  roundedRectPath(ctx, pad, pad, ticketW, ticketH, 56);
  ctx.fillStyle = BRAND.white;
  ctx.fill();
  ctx.clip();

  const text = (font: string, color: string, value: string, x: number, y: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const draw = (block: ReturnType<typeof measure>, y: number, label: string, value: string) => {
    for (const row of block.rows) {
      row.placed.forEach((cell, i) => {
        const x = left + i * (half + 32);
        text(sans(500, 26), label, cell.label, x, y + 22);
        cell.words.forEach((line, j) => text(sans(700, block.size), value, line, x, y + 32 + (j + 1) * (block.size + 8) - 8));
      });
      y += row.h + 30;
    }
  };

  // What happened, how much, for whom
  let y = pad;
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, y, ticketW, topH);
  ctx.clip();
  ctx.fillStyle = top.tile;
  ctx.fillRect(pad, y, ticketW, topH);
  const { squares } = top;
  if (squares) MARK.at.forEach(([mx, my]) => {
    roundedRectPath(ctx, W - pad - 420 + mx * 1.72, y + topH - 420 + my * 1.72, MARK.square * 1.72, MARK.square * 1.72, MARK.radius * 1.72);
    ctx.fillStyle = squares;
    ctx.fill();
  });
  ctx.restore();
  drawMark(ctx, left, y + 54, 62, top.ink === BRAND.white ? BRAND.white : BRAND.forest);
  ctx.textAlign = "right";
  text(sans(500, 28), top.quiet, "Receipt", right, y + 96);
  ctx.textAlign = "left";
  wide(true);
  text(sans(700, 40), top.ink, "DataGrid", left + 84, y + 99);
  const stamp = 92;
  const stampY = y + 176;
  roundedRectPath(ctx, left, stampY, stamp, stamp, 26);
  ctx.fillStyle = top.stamp;
  ctx.fill();
  ctx.save();
  ctx.translate(left + 14, stampY + 14);
  ctx.scale((stamp - 28) / 24, (stamp - 28) / 24);
  ctx.strokeStyle = top.sign;
  ctx.lineWidth = 3;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(new Path2D(STAMP_SIGNS[status.tone]));
  ctx.restore();
  text(sans(700, 38), top.state, status.headline, left + stamp + 26, stampY + 41);
  const amount = formatNaira(r.amount);
  const dot = amount.lastIndexOf(".");
  const size = fitFontSize(ctx, amount, innerW, (s) => sans(700, s), 128, 48);
  text(sans(700, size), top.ink, amount.slice(0, dot), left, y + 396);
  const wholeW = ctx.measureText(amount.slice(0, dot)).width;
  text(sans(700, Math.round(size * 0.55)), top.quiet, amount.slice(dot), left + wholeW, y + 396);
  wide(false);
  text(sans(500, 27), top.quiet, receiptDate(r.issuedAt), left + stamp + 26, stampY + 80);
  text(sans(500, 27), top.quiet, receiptAmountLabel(r.service, r.status, Boolean(r.transferIn)), left, y + 440);
  ctx.fillStyle = top.line;
  ctx.fillRect(left, y + 472, innerW, 2);
  draw(topCells, y + 506, top.quiet, top.ink);
  y += topH;

  // The token or PIN
  if (tokenH) {
    ctx.fillStyle = BRAND.amber;
    ctx.fillRect(pad, y, ticketW, tokenH);
    text(sans(700, 28), BRAND.ink, `${r.tokenLabel || "Token or PIN"}, keep it private`, left, y + 66);
    token.forEach((line, i) => {
      // Shrinks only a single group that is wider than the ticket.
      const fit = fitFontSize(ctx, line, innerW, mono, codeSize, 20);
      text(mono(fit), BRAND.ink, line, left, y + 72 + codeH + i * codeH + groups[i]! * 24);
    });
    y += tokenH;
  }

  // The details
  draw(facts, y + 52, BRAND.muted, BRAND.ink);
  y += factsH;

  // The stub, torn along squares: the reference, for scanners and for people
  const teeth = Math.round(ticketW / 44);
  for (let i = 0; i <= teeth; i++) {
    roundedRectPath(ctx, pad + (i * ticketW) / teeth - 11, y - 11, 22, 22, 5);
    ctx.fillStyle = BRAND.canvas;
    ctx.fill();
  }
  y += 64;
  if (code) {
    const px = Math.min(4, Math.floor(innerW / code.width));
    ctx.fillStyle = BRAND.ink;
    code.bars.forEach((bar) => ctx.fillRect(left + bar.x * px, y, bar.width * px, barsH));
    y += barsH;
  }
  ctx.letterSpacing = "0.04em";
  text(mono(fitFontSize(ctx, r.orderRef, innerW, mono, 38, 20)), BRAND.ink, r.orderRef, left, y + 60);
  ctx.letterSpacing = "0em";
  text(sans(500, 26), BRAND.muted, "Need help? Send us this receipt.", left, y + 104);
  ctx.textAlign = "right";
  text(sans(700, 26), BRAND.ink, ROOT_DOMAIN, right, y + 104);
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
