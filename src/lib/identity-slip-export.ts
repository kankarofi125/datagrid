"use client";

import brandMark from "@/img/image.png";
import { buildImagePdf } from "@/lib/pdf-builder";
import { buildBarcodeWeights, downloadBlob } from "@/lib/receipt-export";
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

/**
 * Render Premium Digital ID Card Slip (for NIN / NIN-by-Phone) on a 2x Retina Canvas.
 */
async function renderPremiumNinCanvas(slip: IdentitySlipData): Promise<HTMLCanvasElement> {
  const scale = 2;
  const width = 900;
  const height = 580;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(scale, scale);

  const [logoImg, photoImg] = await Promise.all([
    loadImage(brandMark.src),
    slip.record.photoDataUrl ? loadImage(slip.record.photoDataUrl) : Promise.resolve(null),
  ]);

  // Outer warm parchment background
  ctx.fillStyle = "#f2f0e9";
  ctx.fillRect(0, 0, width, height);

  // Main ID card container
  const cx = 34;
  const cy = 30;
  const cw = width - 68;
  const ch = height - 60;

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 26);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(7, 45, 32, 0.16)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 26);
  ctx.clip();

  // Top forest-green header band
  const grad = ctx.createLinearGradient(cx, cy, cx + cw, cy + 124);
  grad.addColorStop(0, "#05261a");
  grad.addColorStop(0.65, "#0d4a33");
  grad.addColorStop(1, "#167a50");
  ctx.fillStyle = grad;
  ctx.fillRect(cx, cy, cw, 118);

  // Subtle gold hairline under header
  ctx.fillStyle = "#e6a844";
  ctx.fillRect(cx, cy + 118, cw, 4);

  // Subtle security micro-dot pattern in body
  ctx.fillStyle = "rgba(7, 45, 32, 0.03)";
  for (let gx = cx + 26; gx < cx + cw - 20; gx += 22) {
    for (let gy = cy + 138; gy < cy + ch - 26; gy += 22) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Diagonal subtle background watermark
  ctx.save();
  ctx.translate(cx + cw / 2, cy + ch / 2 + 45);
  ctx.rotate(-0.24);
  ctx.fillStyle = "rgba(7, 45, 32, 0.032)";
  ctx.font = '800 34px "Inter", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("DATAGRID VERIFIED DIGITAL SLIP", 0, -24);
  ctx.fillText("FEDERAL REPUBLIC OF NIGERIA · IDENTITY", 0, 56);
  ctx.restore();

  // Brand emblem in header
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, cx + 28, cy + 26, 56, 56, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logoImg, cx + 22, cy + 20, 68, 68);
    ctx.restore();
  }

  ctx.fillStyle = "#f2b84b";
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("DIGITAL IDENTITY VERIFICATION SLIP", cx + 100, cy + 44);

  ctx.fillStyle = "#ffffff";
  ctx.font = '700 24px "Inter", system-ui, sans-serif';
  ctx.fillText("National Identification Number (NIN)", cx + 100, cy + 74);

  ctx.fillStyle = "rgba(255,255,255,0.74)";
  ctx.font = '500 12px "Inter", system-ui, sans-serif';
  ctx.fillText("Verified via DataGrid · NIMC Registry Check", cx + 100, cy + 96);

  // Status pill top-right
  const badgeText = slip.sandboxMode ? "SANDBOX TEST" : "VERIFIED";
  ctx.save();
  drawRoundedRect(ctx, cx + cw - 170, cy + 36, 142, 34, 17);
  ctx.fillStyle = slip.sandboxMode ? "rgba(242,166,61,0.22)" : "rgba(74,222,128,0.2)";
  ctx.fill();
  ctx.strokeStyle = slip.sandboxMode ? "rgba(242,166,61,0.65)" : "rgba(134,239,172,0.55)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = slip.sandboxMode ? "#fde68a" : "#bbf7d0";
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = "center";
  ctx.fillText(badgeText, cx + cw - 99, cy + 57);
  ctx.restore();

  // Portrait frame (left column)
  const px = cx + 32;
  const py = cy + 148;
  const pw = 180;
  const ph = 218;
  ctx.save();
  drawRoundedRect(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = "#edf2ef";
  ctx.fill();
  ctx.strokeStyle = "rgba(7,45,32,0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();
  if (photoImg) {
    const imgRatio = photoImg.width / Math.max(1, photoImg.height);
    const boxRatio = pw / ph;
    let dw = pw;
    let dh = ph;
    let dx = px;
    let dy = py;
    if (imgRatio > boxRatio) {
      dw = ph * imgRatio;
      dx = px - (dw - pw) / 2;
    } else {
      dh = pw / imgRatio;
      dy = py - (dh - ph) / 2;
    }
    ctx.drawImage(photoImg, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = "#0b3b28";
    ctx.font = '700 44px "Inter", system-ui, sans-serif';
    ctx.textAlign = "center";
    const initials = (slip.record.fullName || slip.subjectName || "ID")
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || "")
      .join("")
      .toUpperCase();
    ctx.fillText(initials || "ID", px + pw / 2, py + ph / 2 + 16);
  }
  ctx.restore();

  // Right biodata grid
  const rx = px + pw + 34;
  const rw = cw - (rx - cx) - 32;

  const drawDatum = (
    label: string,
    value: string,
    x: number,
    y: number,
    maxW: number,
    large = false
  ) => {
    ctx.fillStyle = "#5c6d64";
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = "#07261a";
    ctx.font = large
      ? '700 22px "Inter", system-ui, sans-serif'
      : '600 16px "Inter", system-ui, sans-serif';
    const lines = wrapText(ctx, value || "—", maxW, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, x, y + (large ? 26 : 21) + idx * 20);
    });
  };

  drawDatum("Surname", (slip.record.surname || "—").toUpperCase(), rx, py + 14, rw, true);
  drawDatum(
    "Given Names",
    [slip.record.firstName, slip.record.middleName].filter(Boolean).join(" ").toUpperCase() || "—",
    rx,
    py + 76,
    rw
  );

  const halfW = (rw - 20) / 2;
  drawDatum("Date of Birth", slip.record.dateOfBirth || "—", rx, py + 132, halfW);
  drawDatum("Gender", slip.record.gender || "—", rx + halfW + 20, py + 132, halfW);

  drawDatum("Phone Number", slip.record.phone || "—", rx, py + 188, halfW);
  drawDatum(
    "State / Residence",
    [slip.record.stateOfResidence, slip.record.stateOfOrigin].filter(Boolean)[0] || "Nigeria",
    rx + halfW + 20,
    py + 188,
    halfW
  );

  // Prominent NIN strip
  const ninBoxY = py + ph + 24;
  ctx.save();
  drawRoundedRect(ctx, cx + 32, ninBoxY, cw - 64, 72, 16);
  ctx.fillStyle = "#f4f7f5";
  ctx.fill();
  ctx.strokeStyle = "rgba(22, 134, 83, 0.25)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = "#168653";
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("NATIONAL IDENTIFICATION NUMBER (NIN)", cx + 52, ninBoxY + 23);

  ctx.fillStyle = "#062318";
  ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatGroupedNin(slip.record.nin || "—"), cx + 52, ninBoxY + 56);

  // Micro barcode right side of NIN box
  const bars = buildBarcodeWeights(slip.reference || slip.orderRef, 30);
  let bx = cx + cw - 208;
  ctx.fillStyle = "rgba(7, 38, 26, 0.72)";
  for (const w of bars) {
    ctx.fillRect(bx, ninBoxY + 18, w * 1.4, 34);
    bx += (w + 1.3) * 1.4;
  }
  ctx.restore();

  // Footer strip
  const fy = cy + ch - 22;
  ctx.fillStyle = "#5c6d64";
  ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `ORDER: ${slip.orderRef}  ·  ISSUED: ${formatNigeriaDateTime(slip.issuedAt)} WAT`,
    cx + 32,
    fy
  );
  ctx.textAlign = "right";
  ctx.fillText(
    slip.record.trackingId ? `TRACKING: ${slip.record.trackingId}` : "app.datagrid-ng.com",
    cx + cw - 32,
    fy
  );
  ctx.textAlign = "left";
  ctx.restore();

  // Card crisp border
  drawRoundedRect(ctx, cx, cy, cw, ch, 26);
  ctx.strokeStyle = "rgba(7, 45, 32, 0.14)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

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

  const [logoImg, photoImg] = await Promise.all([
    loadImage(brandMark.src),
    slip.record.photoDataUrl ? loadImage(slip.record.photoDataUrl) : Promise.resolve(null),
  ]);

  ctx.fillStyle = "#f2f0e9";
  ctx.fillRect(0, 0, width, height);

  const cx = 34;
  const cy = 28;
  const cw = width - 68;
  const ch = height - 56;

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(7, 45, 32, 0.14)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.clip();

  // Top accent bar
  const bar = ctx.createLinearGradient(cx, cy, cx + cw, cy);
  bar.addColorStop(0, "#05261a");
  bar.addColorStop(0.65, "#168653");
  bar.addColorStop(1, "#e6a844");
  ctx.fillStyle = bar;
  ctx.fillRect(cx, cy, cw, 7);

  // Masthead
  let y = cy + 34;
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, cx + 30, y, 48, 48, 12);
    ctx.fillStyle = "#f7f8f5";
    ctx.fill();
    ctx.strokeStyle = "rgba(7,45,32,0.1)";
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(logoImg, cx + 24, y - 6, 60, 60);
    ctx.restore();
  }

  ctx.fillStyle = "#06281c";
  ctx.font = '700 22px "Inter", system-ui, sans-serif';
  ctx.fillText("DataGrid Verification Report", cx + 92, y + 22);

  ctx.fillStyle = "#5c6d64";
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${slip.serviceName.toUpperCase()} · OFFICIAL REGISTRY LOOKUP`, cx + 92, y + 42);

  // Status Pill
  const statusLabel = !slip.verified
    ? "NOT FOUND"
    : slip.sandboxMode
      ? "VERIFIED · SANDBOX"
      : "VERIFIED";
  const pillW = slip.sandboxMode ? 172 : 122;
  ctx.save();
  drawRoundedRect(ctx, cx + cw - pillW - 30, y + 8, pillW, 32, 16);
  ctx.fillStyle = !slip.verified
    ? "#fef2f2"
    : slip.sandboxMode
      ? "#fef7e6"
      : "#ecfdf3";
  ctx.fill();
  ctx.strokeStyle = !slip.verified
    ? "#fecaca"
    : slip.sandboxMode
      ? "#f5d28c"
      : "#b7ebd0";
  ctx.stroke();
  ctx.fillStyle = !slip.verified
    ? "#b91c1c"
    : slip.sandboxMode
      ? "#8a5608"
      : "#0e6b42";
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = "center";
  ctx.fillText(statusLabel, cx + cw - 30 - pillW / 2, y + 28);
  ctx.restore();

  y += 72;

  // Subject hero summary box
  const heroH = photoImg ? 132 : 88;
  ctx.save();
  drawRoundedRect(ctx, cx + 30, y, cw - 60, heroH, 16);
  ctx.fillStyle = "#f6f8f5";
  ctx.fill();
  ctx.strokeStyle = "rgba(7,45,32,0.09)";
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

  ctx.fillStyle = "#168653";
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("VERIFIED SUBJECT", textX, y + 30);

  ctx.fillStyle = "#062318";
  ctx.font = '700 22px "Inter", system-ui, sans-serif';
  ctx.fillText(
    (slip.subjectName || slip.record.fullName || slip.record.companyName || "Verified Record").slice(
      0,
      44
    ),
    textX,
    y + 58
  );

  const highlightId = slip.record.tin
    ? `TIN: ${slip.record.tin}${slip.record.nin ? `  ·  NIN: ${slip.record.nin}` : ""}`
    : slip.record.nin
      ? `NIN: ${formatGroupedNin(slip.record.nin)}`
      : slip.record.bvn
        ? `BVN: ${slip.record.bvn}`
        : slip.record.rcNumber
          ? `${slip.record.companyType || "RC"} ${slip.record.rcNumber}  ·  ${slip.record.companyStatus || "Verified"}`
          : slip.record.vehicleNumber
            ? `PLATE: ${slip.record.vehicleNumber}`
            : `REF: ${slip.orderRef}`;

  ctx.fillStyle = "#485951";
  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(highlightId, textX, y + (photoImg ? 92 : 76));
  ctx.restore();

  y += heroH + 28;

  // Section header
  ctx.fillStyle = "#168653";
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText("VERIFIED REGISTRY DETAILS", cx + 32, y);
  y += 16;

  // Two-column fields grid
  const colW = (cw - 84) / 2;
  for (let i = 0; i < fields.length; i += 2) {
    const left = fields[i];
    const right = fields[i + 1];

    ctx.strokeStyle = "rgba(7,45,32,0.08)";
    ctx.beginPath();
    ctx.moveTo(cx + 30, y);
    ctx.lineTo(cx + cw - 30, y);
    ctx.stroke();

    if (left) {
      ctx.fillStyle = "#62736b";
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(left.label.toUpperCase(), cx + 32, y + 20);
      ctx.fillStyle = "#082419";
      ctx.font = '600 14px "Inter", system-ui, sans-serif';
      const lines = wrapText(ctx, left.value, colW, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, cx + 32, y + 40 + idx * 17));
    }

    if (right) {
      const rx = cx + 32 + colW + 20;
      ctx.fillStyle = "#62736b";
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(right.label.toUpperCase(), rx, y + 20);
      ctx.fillStyle = "#082419";
      ctx.font = '600 14px "Inter", system-ui, sans-serif';
      const lines = wrapText(ctx, right.value, colW, 2);
      lines.forEach((ln, idx) => ctx.fillText(ln, rx, y + 40 + idx * 17));
    }

    y += 66;
  }

  // CAC Directors table
  if (directors.length > 0) {
    y += 12;
    ctx.fillStyle = "#168653";
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText("REGISTERED DIRECTORS & OFFICERS", cx + 32, y);
    y += 16;

    for (const d of directors.slice(0, 6)) {
      ctx.save();
      drawRoundedRect(ctx, cx + 30, y, cw - 60, 36, 10);
      ctx.fillStyle = "#f8f9f7";
      ctx.fill();
      ctx.fillStyle = "#082419";
      ctx.font = '600 13px "Inter", system-ui, sans-serif';
      ctx.fillText(d.name.slice(0, 44), cx + 44, y + 22);
      ctx.fillStyle = "#5c6d64";
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = "right";
      ctx.fillText(`${d.role}${d.status ? ` · ${d.status}` : ""}`, cx + cw - 44, y + 22);
      ctx.restore();
      y += 42;
    }
  }

  // Footer verification block
  const fy = cy + ch - 54;
  ctx.strokeStyle = "rgba(7,45,32,0.1)";
  ctx.beginPath();
  ctx.moveTo(cx + 30, fy - 14);
  ctx.lineTo(cx + cw - 30, fy - 14);
  ctx.stroke();

  ctx.fillStyle = "#062318";
  ctx.font = '700 12px "Inter", system-ui, sans-serif';
  ctx.fillText("Verified by DataGrid Nigeria", cx + 32, fy + 6);
  ctx.fillStyle = "#62736b";
  ctx.font = '500 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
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
  ctx.fillStyle = "rgba(7, 38, 26, 0.72)";
  for (const w of bars) {
    ctx.fillRect(bx, fy, w * 1.4, 30);
    bx += (w + 1.3) * 1.4;
  }

  ctx.restore();

  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.strokeStyle = "rgba(7, 45, 32, 0.14)";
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
