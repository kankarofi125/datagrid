"use client";

import brandMark from "@/img/datagrid-mark.png";
import { BRAND, BRAND_TONES } from "@/lib/brand-colors";
import { loadCanvasFonts, type CanvasFonts } from "@/lib/canvas-fonts";
import { buildImagePdf } from "@/lib/pdf-builder";
import { buildBarcodeWeights, downloadBlob } from "@/lib/receipt-export";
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

/**
 * Render the NIN summary report: the export of the forest in-app preview.
 * Only fields the lookup returned are drawn. It must never look like a
 * government-issued card.
 */
async function renderPremiumNinCanvas(slip: IdentitySlipData): Promise<HTMLCanvasElement> {
  const scale = 2;
  const width = 900;
  const cx = 34;
  const cy = 30;
  const cw = width - 68;
  const left = cx + 36;
  const right = cx + cw - 36;

  const [fonts, logoImg, photoImg]: [CanvasFonts, HTMLImageElement | null, HTMLImageElement | null] = await Promise.all([
    loadCanvasFonts(),
    loadImage(brandMark.src),
    slip.record.photoDataUrl ? loadImage(slip.record.photoDataUrl) : Promise.resolve(null),
  ]);

  const r = slip.record;
  const verified = slip.verified;
  const name = subjectDisplayName(slip);
  const givenNames = [r.firstName, r.middleName].filter(Boolean).join(" ");
  const data = (
    verified
      ? [
          ["Surname", r.surname],
          ["Given names", givenNames],
          ["Date of birth", r.dateOfBirth],
          ["Gender", r.gender],
          ["Phone number", r.phone],
          r.stateOfResidence
            ? ["State of residence", r.stateOfResidence]
            : ["State of origin", r.stateOfOrigin],
        ]
      : []
  ).filter((entry): entry is [string, string] => Boolean(entry[1]));

  const bodyTop = cy + 188;
  const photoH = 180;
  const gridH = 44 + Math.ceil(data.length / 2) * 52;
  const bodyH = verified ? Math.max(photoH, gridH) : 72;
  const numberTop = bodyTop + bodyH + 24;
  const footTop = numberTop + 104;
  const footH = r.trackingId ? 112 : 92;
  const height = footTop + footH + cy;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(scale, scale);

  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, width, height);
  drawRoundedRect(ctx, cx, cy, cw, height - cy * 2, 24);
  ctx.fillStyle = BRAND.forest;
  ctx.fill();

  const text = (
    value: string,
    x: number,
    y: number,
    font: string,
    color: string
  ) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const rule = (y: number) => {
    ctx.fillStyle = BRAND.lineOnForest;
    ctx.fillRect(left, y, right - left, 1);
  };

  // Masthead
  let x = left;
  if (logoImg) {
    ctx.drawImage(logoImg, left, cy + 30, 48, 48);
    drawRoundedRect(ctx, left, cy + 30, 48, 48, 9);
    ctx.strokeStyle = BRAND.moss;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    x += 62;
  }
  text("DataGrid", x, cy + 63, `700 24px ${fonts.sans}`, BRAND.white);

  const tone = BRAND_TONES[!verified ? "danger" : slip.sandboxMode ? "warning" : "success"];
  const badgeText = !verified ? "Not found" : slip.sandboxMode ? "Test result" : "Verified";
  ctx.font = `600 13px ${fonts.sans}`;
  const badgeW = ctx.measureText(badgeText).width + 44;
  drawRoundedRect(ctx, right - badgeW, cy + 38, badgeW, 32, 16);
  ctx.fillStyle = tone.soft;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(right - badgeW + 18, cy + 54, 4, 0, Math.PI * 2);
  ctx.fillStyle = tone.text;
  ctx.fill();
  text(badgeText, right - badgeW + 29, cy + 59, `600 13px ${fonts.sans}`, tone.text);

  text(`Lookup report · ${slip.serviceName}`, left, cy + 118, `500 13px ${fonts.sans}`, BRAND.mossLight);
  text(
    slip.serviceCode === "NIN_PHONE"
      ? "NIN by phone verification report"
      : "NIN verification report",
    left,
    cy + 152,
    `700 28px ${fonts.sans}`,
    BRAND.white
  );

  if (!verified) {
    text("No matching record found", left, bodyTop + 30, `600 20px ${fonts.sans}`, tone.onForest);
    text("Check the number and try again.", left, bodyTop + 56, `500 13px ${fonts.sans}`, BRAND.mossLight);
  } else {
    // Portrait, or a neutral placeholder
    const pw = 148;
    ctx.save();
    drawRoundedRect(ctx, left, bodyTop, pw, photoH, 14);
    ctx.fillStyle = BRAND.forest3;
    ctx.fill();
    ctx.clip();
    if (photoImg) {
      const cover = Math.max(pw / photoImg.width, photoH / photoImg.height);
      const dw = photoImg.width * cover;
      const dh = photoImg.height * cover;
      ctx.drawImage(photoImg, left + (pw - dw) / 2, bodyTop + (photoH - dh) / 2, dw, dh);
    } else {
      const mx = left + pw / 2;
      ctx.strokeStyle = BRAND.mossLight;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(mx, bodyTop + 72, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx, bodyTop + 134, 32, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    const gx = left + pw + 28;
    const colW = (right - gx - 20) / 2;
    ctx.font = `700 22px ${fonts.sans}`;
    ctx.fillStyle = BRAND.white;
    ctx.fillText(name || "Name not provided", gx, bodyTop + 22, right - gx);
    data.forEach(([label, value], i) => {
      const dx = gx + (i % 2) * (colW + 20);
      const dy = bodyTop + 56 + Math.floor(i / 2) * 52;
      text(label, dx, dy, `500 12px ${fonts.sans}`, BRAND.mossLight);
      ctx.font = `600 16px ${fonts.num}`;
      ctx.fillStyle = BRAND.white;
      ctx.fillText(value, dx, dy + 22, colW);
    });
  }

  // Number (or order reference) and barcode
  rule(numberTop);
  const nin = verified ? r.nin : undefined;
  text(nin ? "NIN" : "Reference", left, numberTop + 32, `500 12px ${fonts.sans}`, BRAND.mossLight);
  text(
    nin ? formatGroupedNin(nin) : slip.orderRef,
    left,
    numberTop + 70,
    `700 30px ${fonts.num}`,
    BRAND.white
  );

  const bars = buildBarcodeWeights(slip.reference || slip.orderRef, 30);
  const barsW = bars.reduce((sum, w) => sum + (w + 1.3) * 1.4, -1.3 * 1.4);
  drawRoundedRect(ctx, right - barsW - 24, numberTop + 20, barsW + 24, 62, 10);
  ctx.fillStyle = BRAND.white;
  ctx.fill();
  let bx = right - barsW - 12;
  ctx.fillStyle = BRAND.forest;
  for (const w of bars) {
    ctx.fillRect(bx, numberTop + 30, w * 1.4, 42);
    bx += (w + 1.3) * 1.4;
  }

  // Footer
  rule(footTop);
  text(DISCLAIMER, left, footTop + 30, `600 13px ${fonts.sans}`, BRAND.white);
  const meta = `500 11px ${fonts.num}`;
  text(
    `ORDER: ${slip.orderRef}  ·  ISSUED: ${formatNigeriaDateTime(slip.issuedAt)} WAT`,
    left,
    footTop + 56,
    meta,
    BRAND.mossLight
  );
  if (r.trackingId) {
    text(`TRACKING: ${r.trackingId}`, left, footTop + 76, meta, BRAND.mossLight);
  }
  ctx.textAlign = "right";
  text(ROOT_DOMAIN, right, footTop + 56, meta, BRAND.mossLight);
  ctx.textAlign = "left";

  return canvas;
}

/**
 * Render Standard Detailed Verification Report Slip (all 6 services: NIN, BVN, TIN, CAC, Plate).
 */
async function renderStandardSlipCanvas(slip: IdentitySlipData): Promise<HTMLCanvasElement> {
  const scale = 2;
  const width = 900;
  const fields = slip.record.fields || [];
  const directors = slip.record.directors || [];

  const gridRows = Math.ceil(fields.length / 2);
  const directorSectionH = directors.length > 0 ? 58 + Math.min(directors.length, 6) * 44 : 0;
  const portraitHeaderH = slip.record.photoDataUrl ? 156 : 108;
  const height = Math.max(
    640,
    200 + portraitHeaderH + gridRows * 68 + directorSectionH + 100
  );

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(scale, scale);

  const [fonts, logoImg, photoImg]: [CanvasFonts, HTMLImageElement | null, HTMLImageElement | null] = await Promise.all([
    loadCanvasFonts(),
    loadImage(brandMark.src),
    slip.record.photoDataUrl ? loadImage(slip.record.photoDataUrl) : Promise.resolve(null),
  ]);

  ctx.fillStyle = BRAND.canvas;
  ctx.fillRect(0, 0, width, height);

  const cx = 34;
  const cy = 28;
  const cw = width - 68;
  const ch = height - 56;

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.fillStyle = BRAND.white;
  ctx.shadowColor = BRAND.line;
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.clip();

  // Masthead
  let y = cy + 34;
  if (logoImg) {
    ctx.save();
    ctx.drawImage(logoImg, cx + 30, y, 48, 48);
    ctx.restore();
  }

  ctx.fillStyle = BRAND.forest;
  ctx.font = `700 22px ${fonts.sans}`;
  ctx.fillText("DataGrid Verification Report", cx + 92, y + 22);

  ctx.fillStyle = BRAND.muted;
  ctx.font = `600 11px ${fonts.num}`;
  ctx.fillText(`${slip.serviceName.toUpperCase()} · REGISTRY LOOKUP`, cx + 92, y + 42);

  // Status Pill
  const statusLabel = !slip.verified
    ? "NOT FOUND"
    : slip.sandboxMode
      ? "VERIFIED · SANDBOX"
      : "VERIFIED";
  const pillW = slip.sandboxMode ? 172 : 122;
  const pill =
    BRAND_TONES[!slip.verified ? "danger" : slip.sandboxMode ? "warning" : "success"];
  ctx.save();
  drawRoundedRect(ctx, cx + cw - pillW - 30, y + 8, pillW, 32, 16);
  ctx.fillStyle = pill.soft;
  ctx.fill();
  ctx.strokeStyle = pill.line;
  ctx.stroke();
  ctx.fillStyle = pill.text;
  ctx.font = `700 11px ${fonts.num}`;
  ctx.textAlign = "center";
  ctx.fillText(statusLabel, cx + cw - 30 - pillW / 2, y + 28);
  ctx.restore();

  y += 72;

  // Subject hero summary box
  const heroH = photoImg ? 132 : 88;
  ctx.save();
  drawRoundedRect(ctx, cx + 30, y, cw - 60, heroH, 16);
  ctx.fillStyle = BRAND.well;
  ctx.fill();
  ctx.strokeStyle = BRAND.line;
  ctx.stroke();

  let textX = cx + 50;
  if (photoImg) {
    const px = cx + 46;
    const py = y + 14;
    const pw = 88;
    const ph = 104;
    ctx.save();
    drawRoundedRect(ctx, px, py, pw, ph, 12);
    ctx.clip();
    ctx.drawImage(photoImg, px, py, pw, ph);
    ctx.restore();
    textX = px + pw + 22;
  }

  ctx.fillStyle = slip.verified ? BRAND_TONES.success.text : BRAND.muted;
  ctx.font = `700 10px ${fonts.num}`;
  ctx.fillText(slip.verified ? "VERIFIED SUBJECT" : "LOOKUP RESULT", textX, y + 24);

  ctx.fillStyle = BRAND.forest;
  ctx.font = `700 22px ${fonts.sans}`;
  ctx.fillText(
    (slip.verified
      ? subjectDisplayName(slip) || "Name not provided"
      : "No matching record found"
    ).slice(0, 44),
    textX,
    y + 50
  );

  const highlightId = !slip.verified
    ? `REF: ${slip.orderRef}`
    : slip.record.tin
    ? `TIN: ${slip.record.tin}${slip.record.nin ? `  ·  NIN: ${slip.record.nin}` : ""}`
    : slip.record.nin
      ? `NIN: ${formatGroupedNin(slip.record.nin)}`
      : slip.record.bvn
        ? `BVN: ${slip.record.bvn}`
        : slip.record.rcNumber
          ? [`${slip.record.companyType || "RC"} ${slip.record.rcNumber}`, slip.record.companyStatus]
              .filter(Boolean)
              .join("  ·  ")
          : slip.record.vehicleNumber
            ? `PLATE: ${slip.record.vehicleNumber}`
            : `REF: ${slip.orderRef}`;

  ctx.fillStyle = BRAND.muted;
  ctx.font = `600 13px ${fonts.num}`;
  ctx.fillText(highlightId, textX, y + (photoImg ? 92 : 72));
  ctx.restore();

  y += heroH + 28;

  // Section header
  if (fields.length > 0) {
    ctx.fillStyle = BRAND_TONES.success.text;
    ctx.font = `700 10px ${fonts.num}`;
    ctx.fillText(slip.verified ? "VERIFIED REGISTRY DETAILS" : "REGISTRY DETAILS", cx + 32, y);
    y += 16;
  }

  // Two-column fields grid
  const colW = (cw - 84) / 2;
  for (let i = 0; i < fields.length; i += 2) {
    const left = fields[i];
    const right = fields[i + 1];

    ctx.strokeStyle = BRAND.line;
    ctx.beginPath();
    ctx.moveTo(cx + 30, y);
    ctx.lineTo(cx + cw - 30, y);
    ctx.stroke();

    if (left) {
      ctx.fillStyle = BRAND.muted;
      ctx.font = `600 10px ${fonts.num}`;
      ctx.fillText(left.label.toUpperCase(), cx + 32, y + 20);
      ctx.fillStyle = BRAND.forest;
      ctx.font = `600 14px ${fonts.sans}`;
      const lines = wrapText(ctx, left.value, colW, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, cx + 32, y + 40 + idx * 17));
    }

    if (right) {
      const rx = cx + 32 + colW + 20;
      ctx.fillStyle = BRAND.muted;
      ctx.font = `600 10px ${fonts.num}`;
      ctx.fillText(right.label.toUpperCase(), rx, y + 20);
      ctx.fillStyle = BRAND.forest;
      ctx.font = `600 14px ${fonts.sans}`;
      const lines = wrapText(ctx, right.value, colW, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, rx, y + 40 + idx * 17));
    }

    y += 66;
  }

  // CAC Directors table
  if (directors.length > 0) {
    y += 12;
    ctx.fillStyle = BRAND_TONES.success.text;
    ctx.font = `700 10px ${fonts.num}`;
    ctx.fillText("REGISTERED DIRECTORS & OFFICERS", cx + 32, y);
    y += 16;

    for (const d of directors.slice(0, 6)) {
      ctx.save();
      drawRoundedRect(ctx, cx + 30, y, cw - 60, 36, 10);
      ctx.fillStyle = BRAND.well;
      ctx.fill();
      ctx.fillStyle = BRAND.forest;
      ctx.font = `600 13px ${fonts.sans}`;
      ctx.fillText(d.name.slice(0, 44), cx + 44, y + 22);
      ctx.fillStyle = BRAND.muted;
      ctx.font = `600 11px ${fonts.num}`;
      ctx.textAlign = "right";
      ctx.fillText(`${d.role}${d.status ? ` · ${d.status}` : ""}`, cx + cw - 44, y + 22);
      ctx.restore();
      y += 42;
    }
  }

  // Footer verification block
  const fy = cy + ch - 54;
  ctx.strokeStyle = BRAND.line;
  ctx.beginPath();
  ctx.moveTo(cx + 30, fy - 14);
  ctx.lineTo(cx + cw - 30, fy - 14);
  ctx.stroke();

  ctx.fillStyle = BRAND.forest;
  ctx.font = `700 12px ${fonts.sans}`;
  ctx.fillText(DISCLAIMER, cx + 32, fy + 6);
  ctx.fillStyle = BRAND.muted;
  ctx.font = `500 10.5px ${fonts.num}`;
  ctx.fillText(
    `ORDER: ${slip.orderRef}${slip.reference ? ` · VERIFY ID: ${slip.reference.slice(0, 18)}` : ""}`,
    cx + 32,
    fy + 24
  );
  ctx.fillText(
    `ISSUED: ${formatNigeriaDateTime(slip.issuedAt)} WAT · NDPA CONSENT-LOGGED`,
    cx + 32,
    fy + 40
  );

  // Micro barcode
  const bars = buildBarcodeWeights(slip.reference || slip.orderRef, 28);
  let bx = cx + cw - 178;
  ctx.fillStyle = BRAND.forest;
  for (const w of bars) {
    ctx.fillRect(bx, fy, w * 1.4, 30);
    bx += (w + 1.3) * 1.4;
  }

  ctx.restore();

  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.strokeStyle = BRAND.line;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  return canvas;
}

async function renderSlipCanvas(
  slip: IdentitySlipData,
  template: SlipTemplate
): Promise<HTMLCanvasElement> {
  if (
    template === "premium" &&
    (slip.serviceCode === "NIN_VERIFY" || slip.serviceCode === "NIN_PHONE")
  ) {
    return renderPremiumNinCanvas(slip);
  }
  return renderStandardSlipCanvas(slip);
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
