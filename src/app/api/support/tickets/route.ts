import { requireUser } from "@/lib/auth/session";
import { CacheTags, invalidate } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const [user, tickets, disputes, recentOrders] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true, phoneLocal: true, email: true },
    }),
    prisma.supportTicket.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        orderRef: true,
        subject: true,
        body: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.dispute.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        reason: true,
        status: true,
        resolution: true,
        createdAt: true,
        transaction: {
          select: {
            orderRef: true,
            service: true,
            amount: true,
            status: true,
          },
        },
      },
    }),
    prisma.transaction.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        orderRef: true,
        service: true,
        status: true,
        amount: true,
        phone: true,
        customerName: true,
        createdAt: true,
      },
    }),
  ]);

  return privateJson({
    ok: true,
    user: {
      name: user?.name || "",
      phone: user?.phoneLocal || "",
      email: user?.email || "",
    },
    tickets: tickets.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    disputes: disputes.map((d) => ({
      id: d.id,
      reason: d.reason,
      status: d.status,
      resolution: d.resolution,
      createdAt: d.createdAt.toISOString(),
      orderRef: d.transaction.orderRef,
      service: d.transaction.service,
      amount: Number(d.transaction.amount),
      txStatus: d.transaction.status,
    })),
    recentOrders: recentOrders.map((tx) => ({
      orderRef: tx.orderRef,
      service: tx.service,
      status: tx.status,
      amount: Number(tx.amount),
      target: tx.phone || tx.customerName || "",
      createdAt: tx.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`support:${session.userId}`, {
    limit: 10,
    windowSec: 600,
  });
  if (!rl.allowed) {
    return privateJson(
      { error: `Too many requests. Please retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const raw = await req.json().catch(() => ({}));
  const subject = String(raw.subject || "").trim().slice(0, 120);
  const body = String(raw.body || "").trim().slice(0, 1500);
  const orderRef = String(raw.orderRef || "").trim().slice(0, 64) || null;

  if (subject.length < 3) {
    return privateJson(
      { error: "Please choose a topic or enter a short subject." },
      { status: 400 }
    );
  }
  if (body.length < 8) {
    return privateJson(
      { error: "Please describe the issue in at least a few words." },
      { status: 400 }
    );
  }

  if (orderRef) {
    const owned = await prisma.transaction.findFirst({
      where: { orderRef, userId: session.userId },
      select: { id: true },
    });
    if (!owned) {
      return privateJson(
        { error: "That order reference does not match your account." },
        { status: 404 }
      );
    }
  }

  const created = await prisma.supportTicket.create({
    data: {
      userId: session.userId,
      orderRef,
      subject,
      body,
      status: "OPEN",
    },
  });

  await invalidate([CacheTags.admin], true).catch(() => {});

  return privateJson({
    ok: true,
    ticket: {
      id: created.id,
      orderRef: created.orderRef,
      subject: created.subject,
      body: created.body,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    },
  });
}
