"use client";

import brandMark from "@/img/image.png";
import { formatNaira } from "@/lib/money";
import { formatPhoneDisplay } from "@/lib/phone";
import { buildImagePdf } from "@/lib/pdf-builder";
import type { ReceiptData } from "@/lib/receipt";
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
  channel?: string | null;
  token?: string | null;
  tokenLabel?: string | null;
  planName?: string | null;
  issuedAt?: string | Date | null;
};

export function humanizeReceiptService(value: string): string {
  const map: Record<string, string> = {
    DATA: "Data Bundle",
    AIRTIME: "Airtime Top-Up",
    ELECTRICITY: "Electricity Bill",
    CABLE: "Cable TV Subscription",
    EXAM_PIN: "Education PIN",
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
  tone: "success" | "warning" | "danger" | "neutral";
  pillBg: string;
  pillText: string;
  pillBorder: string;
  dot: string;
} {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "COMPLETED" || s === "SUCCESS") {
    return {
      label: "Completed",
      headline: "Transaction Successful",
      tone: "success",
      pillBg: "#ECFDF3",
      pillText: "#0E6B42",
      pillBorder: "#B7EBD0",
      dot: "#168653",
    };
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return {
      label: "Processing",
      headline: "Transaction Processing",
      tone: "warning",
      pillBg: "#FEF7E6",
      pillText: "#8A5608",
      pillBorder: "#F5D28C",
      dot: "#D98E1F",
    };
  }
  if (s === "REFUNDED") {
    return {
      label: "Refunded",
      headline: "Transaction Refunded",
      tone: "neutral",
      pillBg: "#F3F4F6",
      pillText: "#374151",
      pillBorder: "#D1D5DB",
      dot: "#6B7280",
    };
  }
  return {
    label: s ? s.charAt(0) + s.slice(1).toLowerCase() : "Failed",
    headline: "Transaction Failed",
    tone: "danger",
    pillBg: "#FEF2F2",
    pillText: "#B91C1C",
    pillBorder: "#FECACA",
    dot: "#DC2626",
  };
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

export function buildReceiptSummaryText(r: ReceiptExportInput): string {
  const st = resolveReceiptStatus(r.status);
  const service = humanizeReceiptService(r.service);
  const lines = [
    "DataGrid — Official Transaction Receipt",
    "────────────────────────────────",
    `Status: ${st.label}`,
    `Amount: ${formatNaira(r.amount)}`,
    `Service: ${service}`,
  ];
  if (r.planName) lines.push(`Product: ${r.planName}`);
  if (r.phone) lines.push(`Recipient: ${formatPhoneDisplay(r.phone)}`);
  if (r.networkCode) lines.push(`Provider: ${r.networkCode}`);
  if (r.meterNumber) lines.push(`Meter No.: ${r.meterNumber}`);
  if (r.smartCardNumber) lines.push(`Smart Card / IUC: ${r.smartCardNumber}`);
  if (r.customerName) lines.push(`Beneficiary: ${r.customerName}`);
  if (r.token) lines.push(`${r.tokenLabel || "Token / PIN"}: ${r.token}`);
  lines.push(`Reference: ${r.orderRef}`);
  lines.push(`Date: ${formatReceiptIssuedAt(r.issuedAt)}`);
  lines.push(`Channel: ${resolveReceiptChannel(r)}`);
  lines.push("────────────────────────────────");
  lines.push("Verified by DataGrid · datagrid-ng.com");
  return lines.join("\n");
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

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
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

/**
 * Renders the matured, executive DataGrid Transaction Receipt onto a crisp
 * 1080px-wide Retina HTML5 Canvas for PNG and PDF sharing.
 */
export async function renderReceiptCanvas(
  r: ReceiptExportInput
): Promise<HTMLCanvasElement> {
  const W = 1080;
  const padOuter = 56;
  const cardX = padOuter;
  const cardW = W - padOuter * 2; // 968
  const innerX = cardX + 52;
  const innerR = cardX + cardW - 52;
  const innerW = innerR - innerX; // 864

  const st = resolveReceiptStatus(r.status);
  const service = humanizeReceiptService(r.service);
  const issued = formatReceiptIssuedAt(r.issuedAt);
  const channel = resolveReceiptChannel(r);
  const amountLabel =
    r.service.toUpperCase() === "WALLET_FUND" ? "AMOUNT CREDITED" : "AMOUNT PAID";

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Transaction Reference", value: r.orderRef, mono: true },
    { label: "Date & Time", value: issued, mono: true },
    { label: "Service Category", value: service },
  ];
  if (r.planName) rows.push({ label: "Product / Package", value: r.planName });
  if (r.phone) rows.push({ label: "Recipient", value: formatPhoneDisplay(r.phone), mono: true });
  if (r.networkCode) rows.push({ label: "Network / Provider", value: r.networkCode, mono: true });
  if (r.meterNumber) rows.push({ label: "Meter Number", value: r.meterNumber, mono: true });
  if (r.smartCardNumber) rows.push({ label: "Smart Card / IUC", value: r.smartCardNumber, mono: true });
  if (r.customerName) rows.push({ label: "Beneficiary / Customer", value: r.customerName });
  if (r.payerName) rows.push({ label: "Account Holder", value: r.payerName });
  rows.push({ label: "Payment Channel", value: channel });
  rows.push({ label: "Status", value: st.label, highlight: true });

  const sans =
    '"Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const mono =
    '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  // Compute dynamic height accurately
  const rowH = 66;
  const tokenBlockH = r.token ? 182 : 0;
  const cardH = 148 + 206 + 70 + rows.length * rowH + tokenBlockH + 168;
  const H = cardH + padOuter * 2;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  // Warm parchment page frame
  ctx.fillStyle = "#F1EFE9";
  ctx.fillRect(0, 0, W, H);

  // Card drop shadow + pure white executive sheet
  ctx.save();
  ctx.shadowColor = "rgba(7, 36, 25, 0.12)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundedRectPath(ctx, cardX, padOuter, cardW, cardH, 28);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Clip everything inside the rounded card
  ctx.save();
  roundedRectPath(ctx, cardX, padOuter, cardW, cardH, 28);
  ctx.clip();

  // Top 10px forest-green to gold executive hairline rule
  const topGrad = ctx.createLinearGradient(cardX, 0, cardX + cardW, 0);
  topGrad.addColorStop(0, "#072D20");
  topGrad.addColorStop(0.68, "#168653");
  topGrad.addColorStop(1, "#D49430");
  ctx.fillStyle = topGrad;
  ctx.fillRect(cardX, padOuter, cardW, 10);

  // Subtle diagonal watermark behind statement body
  ctx.save();
  ctx.translate(W / 2, H / 2 + 40);
  ctx.rotate(-0.42);
  ctx.fillStyle = "rgba(10, 46, 34, 0.028)";
  ctx.font = `700 54px ${sans}`;
  ctx.textAlign = "center";
  for (let wy = -320; wy <= 320; wy += 190) {
    ctx.fillText("DATAGRID  ·  VERIFIED RECEIPT", 0, wy);
  }
  ctx.restore();

  // ── Masthead ──
  let y = padOuter + 52;
  const logoImg = await loadImage(brandMark.src);
  if (logoImg) {
    ctx.save();
    roundedRectPath(ctx, innerX, y, 64, 64, 14);
    ctx.clip();
    ctx.drawImage(logoImg, innerX - 18, y - 16, 100, 100);
    ctx.restore();
  } else {
    roundedRectPath(ctx, innerX, y, 64, 64, 14);
    ctx.fillStyle = "#072D20";
    ctx.fill();
    ctx.fillStyle = "#86EFAC";
    ctx.font = `700 24px ${mono}`;
    ctx.textAlign = "center";
    ctx.fillText("DG", innerX + 32, y + 41);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#072419";
  ctx.font = `700 32px ${sans}`;
  ctx.fillText("DataGrid", innerX + 82, y + 30);

  ctx.fillStyle = "#66756D";
  ctx.font = `600 16px ${mono}`;
  ctx.fillText("OFFICIAL TRANSACTION RECEIPT", innerX + 82, y + 54);

  // Right-side status pill + date
  ctx.font = `700 17px ${mono}`;
  const pillLabel = st.label.toUpperCase();
  const pillTextW = ctx.measureText(pillLabel).width;
  const pillW = pillTextW + 52;
  const pillH = 38;
  const pillX = innerR - pillW;
  const pillY = y + 2;

  roundedRectPath(ctx, pillX, pillY, pillW, pillH, 19);
  ctx.fillStyle = st.pillBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = st.pillBorder;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pillX + 20, pillY + pillH / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = st.dot;
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = st.pillText;
  ctx.fillText(pillLabel, pillX + 33, pillY + 25);

  ctx.textAlign = "right";
  ctx.fillStyle = "#66756D";
  ctx.font = `500 16px ${mono}`;
  ctx.fillText(issued, innerR, y + 60);

  // ── Executive Amount Summary Band ──
  y += 96;
  const bandH = 186;
  roundedRectPath(ctx, innerX, y, innerW, bandH, 20);
  ctx.fillStyle = "#F7F8F5";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(14, 33, 26, 0.08)";
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#5F6F67";
  ctx.font = `600 17px ${mono}`;
  ctx.fillText(amountLabel, innerX + 34, y + 46);

  const formattedAmount = formatNaira(r.amount);
  const dotIdx = formattedAmount.lastIndexOf(".");
  const whole = dotIdx > 0 ? formattedAmount.slice(0, dotIdx) : formattedAmount;
  const frac = dotIdx > 0 ? formattedAmount.slice(dotIdx) : "";
  const amtSize = formattedAmount.length > 16 ? 48 : 60;

  ctx.fillStyle = "#072419";
  ctx.font = `700 ${amtSize}px ${sans}`;
  ctx.fillText(whole, innerX + 34, y + 114);
  if (frac) {
    const wholeW = ctx.measureText(whole).width;
    ctx.fillStyle = "rgba(7, 36, 25, 0.45)";
    ctx.font = `600 ${Math.round(amtSize * 0.62)}px ${sans}`;
    ctx.fillText(frac, innerX + 34 + wholeW + 2, y + 114);
  }

  const subParts = [
    r.planName || service,
    r.phone ? formatPhoneDisplay(r.phone) : r.meterNumber || r.smartCardNumber || "",
  ].filter(Boolean);
  ctx.fillStyle = "#53635B";
  ctx.font = `500 20px ${sans}`;
  ctx.fillText(subParts.join("  ·  "), innerX + 34, y + 154);

  // Right-side transaction headline badge inside summary band
  ctx.textAlign = "right";
  ctx.fillStyle = "#168653";
  ctx.font = `600 16px ${mono}`;
  ctx.fillText(st.headline.toUpperCase(), innerR - 34, y + 46);
  ctx.fillStyle = "#6B7A72";
  ctx.font = `500 16px ${sans}`;
  ctx.fillText(channel, innerR - 34, y + 154);

  // ── Structured Statement Ledger ──
  y += bandH + 46;
  ctx.textAlign = "left";
  ctx.fillStyle = "#168653";
  ctx.font = `700 16px ${mono}`;
  ctx.fillText("TRANSACTION DETAILS", innerX, y);

  y += 18;
  ctx.strokeStyle = "rgba(14, 33, 26, 0.12)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerR, y);
  ctx.stroke();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowMidY = y + 42;
    ctx.textAlign = "left";
    ctx.fillStyle = "#62726A";
    ctx.font = `500 20px ${sans}`;
    ctx.fillText(row.label, innerX, rowMidY);

    ctx.textAlign = "right";
    ctx.font = row.mono ? `600 20px ${mono}` : `600 21px ${sans}`;
    ctx.fillStyle = row.highlight ? st.pillText : "#0B2219";

    const lines = wrapCanvasLines(ctx, row.value, innerW * 0.58);
    if (lines.length === 1) {
      ctx.fillText(lines[0], innerR, rowMidY);
    } else {
      ctx.fillText(lines[0], innerR, rowMidY - 11);
      ctx.fillText(lines[1], innerR, rowMidY + 14);
    }

    y += rowH;
    if (i < rows.length - 1) {
      ctx.strokeStyle = "rgba(14, 33, 26, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerR, y);
      ctx.stroke();
    }
  }

  // ── Token / PIN Vault (Electricity / Exam PINs) ──
  if (r.token) {
    y += 24;
    const tBoxH = 148;
    roundedRectPath(ctx, innerX, y, innerW, tBoxH, 18);
    ctx.fillStyle = "#072419";
    ctx.fill();

    ctx.textAlign = "left";
    ctx.fillStyle = "#F2A63D";
    ctx.font = `700 16px ${mono}`;
    ctx.fillText(
      `${(r.tokenLabel || "TOKEN / PIN").toUpperCase()}  ·  KEEP PRIVATE`,
      innerX + 28,
      y + 42
    );

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 34px ${mono}`;
    ctx.fillText(r.token, innerX + 28, y + 104);
    y += tBoxH + 10;
  }

  // ── Authenticity Footer + Deterministic Micro-Barcode ──
  y += 32;
  ctx.strokeStyle = "rgba(14, 33, 26, 0.12)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerR, y);
  ctx.stroke();

  y += 38;
  // Shield circle
  ctx.beginPath();
  ctx.arc(innerX + 22, y + 18, 22, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(22, 134, 83, 0.1)";
  ctx.fill();
  ctx.fillStyle = "#168653";
  ctx.font = `700 22px ${sans}`;
  ctx.textAlign = "center";
  ctx.fillText("✓", innerX + 22, y + 26);

  ctx.textAlign = "left";
  ctx.fillStyle = "#0B2219";
  ctx.font = `700 18px ${sans}`;
  ctx.fillText("Verified by DataGrid", innerX + 58, y + 14);
  ctx.fillStyle = "#66756D";
  ctx.font = `500 16px ${sans}`;
  ctx.fillText(
    "Electronically generated official record · No signature required",
    innerX + 58,
    y + 39
  );
  ctx.fillStyle = "#7D8B84";
  ctx.font = `500 15px ${mono}`;
  ctx.fillText("datagrid-ng.com  ·  Quote reference for support", innerX + 58, y + 66);

  // Right-side deterministic micro-barcode
  const bars = buildBarcodeWeights(r.orderRef, 26);
  const totalUnits = bars.reduce((a, b) => a + b + 1.2, 0);
  const unitW = 148 / totalUnits;
  let bx = innerR - 148;
  ctx.fillStyle = "rgba(7, 36, 25, 0.72)";
  for (const w of bars) {
    ctx.fillRect(bx, y - 2, w * unitW, 44);
    bx += (w + 1.2) * unitW;
  }
  ctx.textAlign = "right";
  ctx.fillStyle = "#66756D";
  ctx.font = `600 13px ${mono}`;
  ctx.fillText(r.orderRef.slice(-12), innerR, y + 62);

  // Card outer hairline stroke
  ctx.restore();
  roundedRectPath(ctx, cardX, padOuter, cardW, cardH, 28);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(14, 33, 26, 0.12)";
  ctx.stroke();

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
      const canShareFiles =
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `DataGrid Receipt · ${r.orderRef}`,
          text: buildReceiptSummaryText(r),
        });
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

export function buildSocialShareUrls(r: ReceiptExportInput) {
  const summary = buildReceiptSummaryText(r);
  const subject = `DataGrid Receipt · ${r.orderRef} (${formatNaira(r.amount)})`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(summary)}`,
    email: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(summary)}`,
    twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      `DataGrid Receipt · ${humanizeReceiptService(r.service)} (${formatNaira(r.amount)}) · Ref: ${r.orderRef}`
    )}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent("https://datagrid-ng.com")}&text=${encodeURIComponent(summary)}`,
  };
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
    channel: r.channel,
    token: r.token,
    planName: r.meta?.planName,
    issuedAt: r.deliveredAt || r.createdAt,
  };
}
