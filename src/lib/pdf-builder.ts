import type { ReceiptData } from "@/lib/receipt";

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

function pdfEscapeText(input: string): string {
  // Standard PDF Type1 Helvetica uses WinAnsiEncoding — keep printable ASCII
  // so every PDF viewer renders cleanly without missing-glyph boxes.
  const ascii = input
    .replace(/₦/g, "NGN ")
    .replace(/[–—]/g, "-")
    .replace(/[·•]/g, " | ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ascii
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

function statusDisplay(status: string): { label: string; rgb: [number, number, number] } {
  const s = (status || "").toUpperCase();
  if (s === "DELIVERED" || s === "SUCCESS" || s === "COMPLETED") {
    return { label: "COMPLETED", rgb: [0.086, 0.525, 0.325] };
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return { label: "PROCESSING", rgb: [0.71, 0.45, 0.04] };
  }
  if (s === "REFUNDED") {
    return { label: "REFUNDED", rgb: [0.35, 0.41, 0.38] };
  }
  return { label: s || "UPDATED", rgb: [0.78, 0.22, 0.24] };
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
    `0.957 0.953 0.933 rg 0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)} re f\n` +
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

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ` ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

/**
 * Pure server-compatible vector PDF 1.4 Transaction Advice for `/api/receipts/[orderRef]?format=pdf`.
 * Zero external packages, crisp vector lines, standard CBN-style NGN formatting.
 */
export function buildVectorReceiptPdf(r: ReceiptData): Uint8Array {
  const pageW = 595.28;
  const pageH = 841.89;
  const cardX = 56;
  const cardW = pageW - cardX * 2; // 483.28
  const innerX = cardX + 28;
  const innerR = cardX + cardW - 28;
  const innerW = innerR - innerX;

  const service = humanizeService(r.service);
  const issued = formatWatDate(r.deliveredAt || r.createdAt);
  const st = statusDisplay(r.status);
  const amountLabel =
    r.service.toUpperCase() === "WALLET_FUND" ? "AMOUNT CREDITED" : "AMOUNT PAID";
  const amountText = formatNgnAscii(r.amount);
  const channel =
    r.channel ||
    (r.service.toUpperCase() === "WALLET_FUND"
      ? "Dedicated Virtual Account"
      : r.service.toUpperCase() === "WALLET_TRANSFER"
        ? "DataGrid Instant Transfer"
        : "DataGrid Wallet");

  const rows: [string, string][] = [
    ["Transaction Reference", r.orderRef],
    ["Date & Time", issued],
    ["Service Category", service],
  ];
  if (r.meta?.planName) rows.push(["Product / Package", r.meta.planName]);
  if (r.phone) rows.push(["Recipient", r.phone]);
  if (r.networkCode) rows.push(["Network / Provider", r.networkCode]);
  if (r.meterNumber) rows.push(["Meter Number", r.meterNumber]);
  if (r.smartCardNumber) rows.push(["Smart Card / IUC", r.smartCardNumber]);
  if (r.customerName) rows.push(["Beneficiary / Name", r.customerName]);
  if (r.payerName) rows.push(["Account Holder", r.payerName]);
  rows.push(["Payment Channel", channel]);
  rows.push(["Status", st.label]);

  const ops: string[] = [];
  const textAt = (
    font: "F1" | "F2" | "F3",
    size: number,
    x: number,
    y: number,
    text: string,
    rgb: [number, number, number] = [0.055, 0.129, 0.102]
  ) => {
    ops.push(
      `BT /${font} ${size} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ` +
        `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscapeText(text)}) Tj ET`
    );
  };

  // Approximate right-aligned placement using average glyph width ratio for Helvetica/Courier
  const textRight = (
    font: "F1" | "F2" | "F3",
    size: number,
    rightX: number,
    y: number,
    text: string,
    rgb: [number, number, number] = [0.055, 0.129, 0.102]
  ) => {
    const clean = pdfEscapeText(text);
    const charRatio = font === "F3" ? 0.6 : font === "F2" ? 0.54 : 0.51;
    const approxW = clean.length * size * charRatio;
    textAt(font, size, Math.max(innerX + 120, rightX - approxW), y, text, rgb);
  };

  const rectFill = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number]
  ) => {
    ops.push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ` +
        `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
    );
  };

  const rectStroke = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number],
    lw = 0.75
  ) => {
    ops.push(
      `${lw.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ` +
        `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  };

  const line = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rgb: [number, number, number],
    lw = 0.6
  ) => {
    ops.push(
      `${lw.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ` +
        `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  };

  // Warm parchment background + clean white document sheet
  rectFill(0, 0, pageW, pageH, [0.957, 0.953, 0.933]);

  const topY = pageH - 44;
  const tokenH = r.token ? 76 : 0;
  const rowsHeight = rows.length * 29;
  const cardH = Math.min(pageH - 88, 286 + rowsHeight + tokenH);
  const cardBottomY = topY - cardH;

  rectFill(cardX, cardBottomY, cardW, cardH, [1, 1, 1]);
  rectStroke(cardX, cardBottomY, cardW, cardH, [0.85, 0.87, 0.86], 0.8);

  // Top executive forest-green & gold accent strips
  rectFill(cardX, topY - 6, cardW * 0.76, 6, [0.039, 0.18, 0.133]);
  rectFill(cardX + cardW * 0.76, topY - 6, cardW * 0.24, 6, [0.85, 0.6, 0.2]);

  // Masthead
  let y = topY - 36;
  rectFill(innerX, y - 6, 26, 26, [0.039, 0.18, 0.133]);
  textAt("F2", 11, innerX + 5.5, y + 3, "DG", [0.53, 0.93, 0.67]);
  textAt("F2", 17, innerX + 36, y + 6, "DataGrid", [0.039, 0.18, 0.133]);
  textAt("F1", 8.5, innerX + 36, y - 6, "OFFICIAL TRANSACTION RECEIPT", [0.42, 0.47, 0.44]);

  textRight("F2", 9.5, innerR, y + 7, st.label, st.rgb);
  textRight("F1", 8.5, innerR, y - 6, issued, [0.42, 0.47, 0.44]);

  // Summary box (light alabaster-sage)
  y -= 24;
  const sumH = 86;
  const sumBottom = y - sumH;
  rectFill(innerX, sumBottom, innerW, sumH, [0.968, 0.973, 0.961]);
  rectStroke(innerX, sumBottom, innerW, sumH, [0.87, 0.89, 0.87], 0.7);

  textAt("F1", 8.5, innerX + 18, y - 22, amountLabel, [0.4, 0.46, 0.43]);
  textAt("F2", 24, innerX + 18, y - 50, amountText, [0.031, 0.145, 0.102]);
  const summaryLine = [r.meta?.planName || service, r.phone || r.meterNumber || r.smartCardNumber]
    .filter(Boolean)
    .join(" | ");
  textAt("F1", 9.5, innerX + 18, y - 70, summaryLine, [0.35, 0.41, 0.38]);

  // Statement details header
  y = sumBottom - 26;
  textAt("F2", 8.5, innerX, y, "TRANSACTION DETAILS", [0.086, 0.525, 0.325]);
  y -= 10;
  line(innerX, y, innerR, y, [0.86, 0.88, 0.87], 0.8);

  // Key-value rows
  for (let i = 0; i < rows.length; i++) {
    const [k, v] = rows[i];
    const rowY = y - 19;
    const isStatus = k === "Status";
    const isRef = k === "Transaction Reference";
    textAt("F1", 9.2, innerX, rowY, k, [0.42, 0.47, 0.44]);
    const wrapped = wrapText(v, 44);
    textRight(
      isRef ? "F3" : isStatus ? "F2" : "F2",
      isRef ? 9 : 9.5,
      innerR,
      rowY,
      wrapped[0],
      isStatus ? st.rgb : [0.055, 0.129, 0.102]
    );
    y -= 29;
    if (i < rows.length - 1) {
      line(innerX, y, innerR, y, [0.91, 0.92, 0.91], 0.5);
    }
  }

  // Optional Token / PIN Vault
  if (r.token) {
    y -= 14;
    const boxH = 58;
    const boxBottom = y - boxH;
    rectFill(innerX, boxBottom, innerW, boxH, [0.039, 0.18, 0.133]);
    textAt("F2", 8, innerX + 16, y - 18, "TOKEN / PIN  (KEEP PRIVATE)", [0.95, 0.65, 0.24]);
    textAt("F3", 15, innerX + 16, y - 42, r.token, [1, 1, 1]);
    y = boxBottom;
  }

  // Verification Footer
  const footY = Math.max(cardBottomY + 26, y - 34);
  line(innerX, footY + 20, innerR, footY + 20, [0.88, 0.89, 0.88], 0.6);
  textAt("F2", 8.5, innerX, footY + 4, "Verified by DataGrid", [0.086, 0.525, 0.325]);
  textAt(
    "F1",
    8,
    innerX,
    footY - 9,
    "Electronically generated official record. Quote your reference for support.",
    [0.44, 0.49, 0.46]
  );
  textRight("F3", 8, innerR, footY + 4, "datagrid-ng.com", [0.42, 0.47, 0.44]);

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
