import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { receiptHtml, receiptPlainText } from "@/lib/receipt";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ orderRef: string }> }
) {
  // Authenticate BEFORE querying DB so unauthenticated callers cannot enumerate orderRefs.
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const { orderRef } = await params;
  const cleanRef = (orderRef || "").trim();
  if (!cleanRef || cleanRef.length > 64) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  const tx = await prisma.transaction.findUnique({ where: { orderRef: cleanRef } });
  if (!tx) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  let isStaff = false;
  if (session.adminUsername) {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true, isActive: true },
    });
    isStaff = Boolean(
      dbUser?.isActive &&
        (dbUser.role === "ADMIN" || dbUser.role === "SUPER_ADMIN")
    );
  }
  const isOwner = tx.userId === session.userId;
  if (!isStaff && !isOwner) {
    return privateJson({ error: "Not found" }, { status: 404 });
  }

  let meta: { planName?: string } | null = null;
  try {
    meta = tx.meta ? JSON.parse(tx.meta) : null;
  } catch {
    meta = null;
  }

  const data = {
    orderRef: tx.orderRef,
    service: tx.service,
    status: tx.status,
    amount: Number(tx.amount),
    phone: tx.phone,
    networkCode: tx.networkCode,
    meterNumber: tx.meterNumber,
    smartCardNumber: tx.smartCardNumber,
    customerName: tx.customerName,
    token: tx.token,
    packageCode: tx.packageCode,
    deliveredAt: tx.deliveredAt,
    createdAt: tx.createdAt,
    meta,
  };

  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "html";
  const safeFilename = tx.orderRef.replace(/[^\w.-]/g, "") || "receipt";

  if (format === "txt") {
    return new NextResponse(receiptPlainText(data), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}.txt"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, max-age=0",
        Vary: "Cookie, Authorization",
      },
    });
  }

  return new NextResponse(receiptHtml(data), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "Cache-Control": "private, no-store, max-age=0",
      Vary: "Cookie, Authorization",
    },
  });
}
