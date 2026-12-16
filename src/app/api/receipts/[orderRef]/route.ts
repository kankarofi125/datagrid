import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { buildVectorReceiptPdf } from "@/lib/pdf-builder";
import { receiptHtml, receiptPlainText, type ReceiptData } from "@/lib/receipt";

function resolveChannelName(
  service: string,
  fundingProvider?: string | null
): string {
  if (service === "WALLET_FUND") {
    if (fundingProvider === "PAYRANT") return "PalmPay Virtual Account";
    if (fundingProvider === "MONNIFY") return "Monnify Bank Transfer";
    if (fundingProvider === "PAYSTACK") return "Paystack Checkout";
    return "Dedicated Virtual Account";
  }
  if (service === "WALLET_TRANSFER") return "DataGrid Instant Transfer";
  if (service === "COMMISSION_PAYOUT") return "Commission Balance";
  return "DataGrid Wallet";
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ orderRef: string }> }
) {
  // Authenticate BEFORE querying DB so unauthenticated callers cannot enumerate orderRefs.
  // Accept either an isolated admin session (`dg_admin_session`) or the owning customer session.
  const [adminSession, userSession] = await Promise.all([
    requireAdmin(),
    requireUser({ allowWithoutPin: true }),
  ]);
  if (!adminSession?.userId && !userSession?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const { orderRef } = await params;
  const cleanRef = (orderRef || "").trim();
  if (!cleanRef || cleanRef.length > 64) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const tx = await prisma.transaction.findUnique({
    where: { orderRef: cleanRef },
    include: {
      user: { select: { name: true, phoneLocal: true } },
    },
  });
  if (!tx) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const isStaff = Boolean(adminSession?.userId);
  const isOwner = Boolean(userSession?.userId && tx.userId === userSession.userId);
  if (!isStaff && !isOwner) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  let meta: { planName?: string } | null = null;
  try {
    meta = tx.meta ? JSON.parse(tx.meta) : null;
  } catch {
    meta = null;
  }

  const data: ReceiptData = {
    orderRef: tx.orderRef,
    service: tx.service,
    status: tx.status,
    amount: Number(tx.amount),
    phone: tx.phone,
    networkCode: tx.networkCode,
    meterNumber: tx.meterNumber,
    smartCardNumber: tx.smartCardNumber,
    customerName: tx.customerName,
    payerName: tx.user?.name || tx.user?.phoneLocal || null,
    channel: resolveChannelName(tx.service, tx.fundingProvider),
    token: tx.token,
    packageCode: tx.packageCode,
    deliveredAt: tx.deliveredAt,
    createdAt: tx.createdAt,
    meta,
  };

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") || "html").toLowerCase();
  const autoPrint = searchParams.get("print") === "1";
  const safeFilename = tx.orderRef.replace(/[^\w.-]/g, "") || "receipt";

  if (format === "pdf") {
    const pdfBytes = buildVectorReceiptPdf(data);
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="DataGrid-Receipt-${safeFilename}.pdf"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "Cookie, Authorization",
      },
    });
  }

  if (format === "txt") {
    return new NextResponse(receiptPlainText(data), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="DataGrid-Receipt-${safeFilename}.txt"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "Cookie, Authorization",
      },
    });
  }

  const encodedRef = encodeURIComponent(tx.orderRef);
  return new NextResponse(
    receiptHtml(data, {
      autoPrint,
      pdfUrl: `/api/receipts/${encodedRef}?format=pdf`,
      txtUrl: `/api/receipts/${encodedRef}?format=txt`,
    }),
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "Cookie, Authorization",
      },
    }
  );
}
