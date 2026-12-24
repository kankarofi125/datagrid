"use client";

import { BRAND, BRAND_TONES } from "@/lib/brand-colors";
import { loadCanvasFonts } from "@/lib/canvas-fonts";
import { buildImagePdf } from "@/lib/pdf-builder";
import { downloadBlob, drawMark } from "@/lib/receipt-export";
import { ROOT_DOMAIN } from "@/lib/domains";
import { formatNigeriaDateTime } from "@/lib/time";

export type SlipDirector = {
  name: string;
  role: string;
  status?: string;
  address?: string;
};

export type SlipField = {
  label: string;
  value: string;
};

export type IdentitySlipData = {
  orderRef: string;
  reference: string | null;
  serviceCode: string;
  serviceName: string;
  sandboxMode: boolean;
  verified: boolean;
  issuedAt: string;
  subjectName: string | null;
  record: {
    fullName?: string;
    surname?: string;
    firstName?: string;
    middleName?: string;
    nin?: string;
    bvn?: string;
    tin?: string;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    gender?: string;
    address?: string;
    stateOfOrigin?: string;
    lgaOfOrigin?: string;
    stateOfResidence?: string;
    trackingId?: string;
    photoDataUrl?: string;
    companyName?: string;
    rcNumber?: string;
    companyType?: string;
    companyStatus?: string;
    directors?: SlipDirector[];
    vehicleNumber?: string;
    vehicleName?: string;
    vehicleColor?: string;
    fields: SlipField[];
  };
};

export type SlipTemplate = "premium" | "standard";

function formatGroupedNin(nin: string): string {
  const digits = nin.replace(/\D/g, "");
  if (digits.length === 11) {
    return `${digits.slice(0, 4)}   ${digits.slice(4, 7)}   ${digits.slice(7)}`;
  }
  return nin;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined" || !src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["—"];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

const DISCLAIMER = "Issued by DataGrid. This is not a government-issued document.";

/** The name the lookup returned, or "" when it returned none. */
function subjectDisplayName(slip: IdentitySlipData): string {
  const r = slip.record;
  return (
    slip.subjectName ||
    r.fullName ||
    r.companyName ||
    [r.firstName, r.middleName, r.surname].filter(Boolean).join(" ")
  );
}

/** The number the lookup was about, as the one big line of the slip. */
function keyNumber(slip: IdentitySlipData): [label: string, value: string] {
  const r = slip.record;
  if (slip.verified) {
    if (r.tin) return ["TIN", r.tin];
    if (r.nin) return ["NIN", formatGroupedNin(r.nin)];
    if (r.bvn) return ["BVN", r.bvn];
    if (r.rcNumber) return [r.companyType || "RC number", r.rcNumber];
    if (r.vehicleNumber) return ["Plate number", r.vehicleNumber];
  }
  return ["Order", slip.orderRef];
}

/**
 * The slip as a picture: a dark tile with the person and the number, then the details.
 * The short NIN slip (`premium`) keeps its few details on the dark tile. Only what the
 * lookup returned is drawn, and it must never look like a government-issued card.
 */
async function renderSlipCanvas(slip: IdentitySlipData, template: SlipTemplate): Promise<HTMLCanvasElement> {
  const scale = 2;
  const W = 900;
  const pad = 20;
  const gap = 10;
  const tileW = W - pad * 2;
  const left = pad + 36;
  const right = W - pad - 36;
  const innerW = right - left;
  const colW = (innerW - 32) / 2;
  const photoW = 150;
  const photoH = 180;

  const r = slip.record;
  const short = template === "premium" && (slip.serviceCode === "NIN_VERIFY" || slip.serviceCode === "NIN_PHONE");
  const fields: SlipField[] = !slip.verified
    ? []
    : short
      ? [
          { label: "Surname", value: r.surname },
          { label: "Given names", value: [r.firstName, r.middleName].filter(Boolean).join(" ") },
          { label: "Date of birth", value: r.dateOfBirth },
          { label: "Gender", value: r.gender },
          { label: "Phone number", value: r.phone },
          r.stateOfResidence
            ? { label: "State of residence", value: r.stateOfResidence }
            : { label: "State of origin", value: r.stateOfOrigin },
        ].filter((field): field is SlipField => Boolean(field.value))
      : r.fields || [];
  const directors = short ? [] : r.directors || [];

  const [fonts, photo] = await Promise.all([
    loadCanvasFonts(),
    r.photoDataUrl ? loadImage(r.photoDataUrl) : Promise.resolve(null),
  ]);
  let cut = "";
  const sans = (weight: number, size: number) => `${weight} ${cut}${size}px ${fonts.sans}`;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  // Measured first: the picture is as tall as what is on it.
  ctx.font = sans(700, 17);
  const cells = fields.map((field) => ({ label: field.label, lines: wrapText(ctx, field.value, colW, 3) }));
  const cellRows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => {
    const pair = cells.slice(i * 2, i * 2 + 2);
    return { pair, h: 44 + Math.max(...pair.map((cell) => cell.lines.length)) * 22 };
  });
  const cellsH = cellRows.reduce((h, row) => h + row.h, 0);
  ctx.font = sans(700, 38);
  const title = slip.verified ? subjectDisplayName(slip) || "Name not provided" : "No matching record found";
  const titleW = photo ? innerW - photoW - 28 : innerW;
  const titleLines = wrapText(ctx, title, titleW / 1.2, 3);
  const heroH = Math.max(photo ? photoH : 0, titleLines.length * 42 + 80);
  const topH = 120 + heroH + 36 + (short && cellsH ? cellsH + 12 : 0);
  const listH = directors.length ? 60 + directors.length * 46 : 0;
  const footLines = [
    `Order ${slip.orderRef}, issued ${formatNigeriaDateTime(slip.issuedAt)} WAT`,
    [slip.reference && `Lookup ID ${slip.reference}`, r.trackingId && `Tracking ID ${r.trackingId}`]
      .filter(Boolean)
      .join(", "),
    ROOT_DOMAIN,
  ].filter(Boolean);
  const height =
    pad + topH + (!short && cellsH ? gap + cellsH + 24 : 0) + (listH ? gap + listH : 0) + 48 + footLines.length * 20 + pad;

  canvas.width = W * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, W, height);

  const tile = (color: string, y: number, h: number) => {
    drawRoundedRect(ctx, pad, y, tileW, h, 26);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const text = (font: string, color: string, value: string, x: number, y: number, maxWidth?: number) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  };
  const wide = (on: boolean) => {
    cut = on ? "expanded " : "";
    ctx.letterSpacing = on ? "-0.03em" : "0em";
  };
  const drawCells = (top: number, dark: boolean) => {
    let y = top;
    cellRows.forEach((row, i) => {
      if (i > 0 || dark) {
        ctx.fillStyle = dark ? BRAND.lineOnForest : BRAND.line;
        ctx.fillRect(left, y, innerW, 1);
      }
      row.pair.forEach((cell, col) => {
        const x = left + col * (colW + 32);
        text(sans(500, 13), dark ? BRAND.mossLight : BRAND.muted, cell.label, x, y + 25);
        cell.lines.forEach((line, j) =>
          text(sans(700, 17), dark ? BRAND.white : BRAND.ink, line, x, y + 48 + j * 22, colW)
        );
      });
      y += row.h;
    });
  };

  // Who or what was looked up
  let y = pad;
  tile(BRAND.forest, y, topH);
  drawMark(ctx, left, y + 32, 34);
  wide(true);
  text(sans(700, 22), BRAND.white, "DataGrid", left + 46, y + 57);
  wide(false);
  const state = !slip.verified ? "Not found" : slip.sandboxMode ? "Test result" : "Record found";
  const tone = BRAND_TONES[!slip.verified ? "danger" : slip.sandboxMode ? "warning" : "success"];
  ctx.textAlign = "right";
  text(sans(700, 15), tone.onForest, state, right, y + 50);
  text(sans(500, 13), BRAND.mossLight, slip.serviceName, right, y + 70);
  ctx.textAlign = "left";

  const heroTop = y + 120;
  let x = left;
  if (photo) {
    ctx.save();
    drawRoundedRect(ctx, left, heroTop, photoW, photoH, 18);
    ctx.clip();
    const cover = Math.max(photoW / photo.width, photoH / photo.height);
    const w = photo.width * cover;
    const h = photo.height * cover;
    ctx.drawImage(photo, left + (photoW - w) / 2, heroTop + (photoH - h) / 2, w, h);
    ctx.restore();
    x += photoW + 28;
  }
  wide(true);
  titleLines.forEach((line, i) => text(sans(700, 38), BRAND.white, line, x, heroTop + 32 + i * 42, titleW));
  const [label, number] = keyNumber(slip);
  const numberY = heroTop + titleLines.length * 42;
  text(sans(700, 27), BRAND.white, number, x, numberY + 66, titleW);
  wide(false);
  text(sans(500, 14), BRAND.mossLight, label, x, numberY + 32);
  if (short && cellsH) drawCells(heroTop + heroH + 24, true);
  y += topH;

  // The details
  if (!short && cellsH) {
    y += gap;
    tile(BRAND.white, y, cellsH + 24);
    drawCells(y + 10, false);
    y += cellsH + 24;
  }
  if (listH) {
    y += gap;
    tile(BRAND.white, y, listH);
    text(sans(700, 17), BRAND.ink, "Directors and officers", left, y + 38);
    directors.forEach((person, i) => {
      const rowY = y + 52 + i * 46;
      ctx.fillStyle = BRAND.line;
      ctx.fillRect(left, rowY, innerW, 1);
      text(sans(700, 15), BRAND.ink, person.name, left, rowY + 29, innerW * 0.6);
      ctx.textAlign = "right";
      text(sans(500, 14), BRAND.muted, [person.role, person.status].filter(Boolean).join(", "), right, rowY + 29, innerW * 0.36);
      ctx.textAlign = "left";
    });
    y += listH;
  }

  text(sans(700, 15), BRAND.ink, DISCLAIMER, pad + 6, y + 36);
  footLines.forEach((line, i) => text(sans(500, 13), BRAND.muted, line, pad + 6, y + 60 + i * 20));
  return canvas;
}

function slipFilenameStem(slip: IdentitySlipData, template: SlipTemplate): string {
  const cleanCode = slip.serviceCode.replace(/[^A-Z0-9_]/gi, "");
  const cleanRef = (slip.orderRef || "slip").replace(/[^\w.-]/g, "");
  return `DataGrid-${cleanCode}-${template === "premium" ? "Premium" : "Report"}-${cleanRef}`;
}

export async function renderIdentitySlipBlob(
  slip: IdentitySlipData,
  template: SlipTemplate,
  format: "image" | "pdf"
): Promise<{ blob: Blob; filename: string; mime: string }> {
  const canvas = await renderSlipCanvas(slip, template);
  const stem = slipFilenameStem(slip, template);

  if (format === "image") {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not export PNG slip"))),
        "image/png",
        1
      );
    });
    return { blob, filename: `${stem}.png`, mime: "image/png" };
  }

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode slip PDF"))),
      "image/jpeg",
      0.95
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildImagePdf(jpegBytes, canvas.width, canvas.height, {
    title: `DataGrid ${slip.serviceName} (${slip.orderRef})`,
    subject: slip.subjectName || slip.serviceName,
  });
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return {
    blob: new Blob([copy.buffer], { type: "application/pdf" }),
    filename: `${stem}.pdf`,
    mime: "application/pdf",
  };
}

export async function downloadIdentitySlip(
  slip: IdentitySlipData,
  template: SlipTemplate,
  format: "image" | "pdf"
): Promise<string> {
  const { blob, filename } = await renderIdentitySlipBlob(slip, template, format);
  downloadBlob(blob, filename);
  return filename;
}

/**
 * Shares strictly the generated PNG image or PDF file (never plain text).
 */
export async function shareIdentitySlip(
  slip: IdentitySlipData,
  template: SlipTemplate,
  format: "image" | "pdf"
): Promise<{ outcome: "shared" | "downloaded" | "cancelled"; filename: string }> {
  const { blob, filename, mime } = await renderIdentitySlipBlob(
    slip,
    template,
    format
  );

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], filename, { type: mime });
      const data: ShareData = { files: [file] };
      const canShare =
        typeof navigator.canShare === "function" ? navigator.canShare(data) : true;
      if (canShare) {
        await navigator.share(data);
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

/**
 * Print the high-resolution rendered slip directly via an isolated print iframe
 * (falls back to downloading/opening the PDF slip if native print is blocked).
 */
export async function printIdentitySlip(
  slip: IdentitySlipData,
  template: SlipTemplate
): Promise<"printed" | "pdf_fallback"> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return "pdf_fallback";
  }

  const canvas = await renderSlipCanvas(slip, template);
  const dataUrl = canvas.toDataURL("image/png", 1);

  return new Promise<"printed" | "pdf_fallback">((resolve) => {
    try {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.visibility = "hidden";
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      const win = iframe.contentWindow;
      if (!doc || !win) {
        iframe.remove();
        void downloadIdentitySlip(slip, template, "pdf");
        resolve("pdf_fallback");
        return;
      }

      const cleanup = () => {
        window.setTimeout(() => {
          if (iframe.parentNode) iframe.remove();
        }, 400);
      };

      const safeTitle = `DataGrid ${slip.serviceName} (${slip.orderRef})`.replace(
        /[<>"]/g,
        ""
      );

      doc.open();
      doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: auto; margin: 10mm; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    display: flex;
    align-items: flex-start;
    justify-content: center;
  }
  img {
    display: block;
    max-width: 100%;
    max-height: 100vh;
    width: auto;
    height: auto;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
</style>
</head>
<body>
  <img id="slip-img" alt="Verified Slip" />
</body>
</html>`);
      doc.close();

      const img = doc.getElementById("slip-img") as HTMLImageElement | null;
      if (!img) {
        cleanup();
        resolve("pdf_fallback");
        return;
      }

      let printed = false;
      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        try {
          win.addEventListener("afterprint", cleanup, { once: true });
          win.focus();
          win.print();
          // Safety cleanup for mobile browsers that do not fire afterprint
          window.setTimeout(cleanup, 20_000);
          resolve("printed");
        } catch {
          cleanup();
          void downloadIdentitySlip(slip, template, "pdf");
          resolve("pdf_fallback");
        }
      };

      img.onload = triggerPrint;
      img.onerror = () => {
        cleanup();
        void downloadIdentitySlip(slip, template, "pdf");
        resolve("pdf_fallback");
      };
      img.src = dataUrl;
    } catch {
      void downloadIdentitySlip(slip, template, "pdf");
      resolve("pdf_fallback");
    }
  });
}
