import { adminGate } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { creditWalletInTx, runWalletTransaction } from "@/lib/wallet/service";
import { makeOrderRef } from "@/lib/order-ref";
import { parseStrictAmount } from "@/lib/money";
import { getClientIp } from "@/lib/rate-limit";
import {
  cached,
  CacheKeys,
  CacheTags,
  CacheTTL,
  invalidate,
} from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

const MAX_MANUAL_CREDIT_NGN = 10_000_000;

export async function GET() {
  const { error } = await adminGate();
  if (error) return error;

  const data = await cached(
    CacheKeys.adminWalletRequests(),
    async () => {
      const requests = await prisma.walletCreditRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
      });

      const userIds = [...new Set(requests.map((request) => request.userId))];
      const users = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, phoneLocal: true, name: true },
      });
      const usersById = Object.fromEntries(users.map((user) => [user.id, user]));

      return {
        requests: requests.map((request) => ({
          id: request.id,
          userId: request.userId,
          phone: usersById[request.userId]?.phoneLocal,
          name: usersById[request.userId]?.name,
          amount: Number(request.amount),
          reason: request.reason,
          status: request.status,
          requestedBy: request.requestedBy,
          approvedBy: request.approvedBy,
          createdAt: request.createdAt,
        })),
      };
    },
    { ttl: CacheTTL.realtime, tags: [CacheTags.admin] }
  );

  return privateJson(data);
}

/** Create credit request (first approval step) */
export async function POST(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const phone = String(body.phone || "").replace(/\D/g, "");
  const amount = parseStrictAmount(body.amount, {
    min: 1,
    max: MAX_MANUAL_CREDIT_NGN,
  });
  const reason = String(body.reason || "Manual credit").trim().slice(0, 200);

  if (amount === null) {
    return privateJson(
      {
        error: `Amount must be between ₦1 and ₦${MAX_MANUAL_CREDIT_NGN.toLocaleString("en-NG")}`,
      },
      { status: 400 }
    );
  }
  if (!reason) {
    return privateJson({ error: "Reason is required" }, { status: 400 });
  }

  const local = phone.startsWith("0")
    ? phone
    : phone.startsWith("234")
      ? `0${phone.slice(3)}`
      : phone
        ? `0${phone}`
        : "";
  const e164 = local.length === 11 ? `+234${local.slice(1)}` : "";

  let user = local
    ? await prisma.user.findFirst({
        where: {
          OR: [
            { phoneLocal: local },
            ...(e164 ? [{ phone: e164 }] : []),
            { phoneLocal: phone },
          ],
        },
      })
    : null;
  if (!user && body.userId) {
    user = await prisma.user.findUnique({ where: { id: String(body.userId) } });
  }
  if (!user) {
    return privateJson(
      { error: `User not found for ${local || body.userId || "query"}` },
      { status: 404 }
    );
  }
  if (user.id === session!.userId) {
    return privateJson(
      { error: "Cannot request a manual credit to your own account" },
      { status: 403 }
    );
  }

  const row = await prisma.walletCreditRequest.create({
    data: {
      userId: user.id,
      amount,
      reason,
      requestedBy: session!.userId!,
      status: "PENDING",
    },
  });

  await writeAudit({
    actorId: session!.userId,
    action: "WALLET_CREDIT_REQUEST",
    entityType: "WalletCreditRequest",
    entityId: row.id,
    ip: getClientIp(req),
    after: { amount, userId: user.id, reason },
  });
  await invalidate(CacheTags.admin, true).catch(() => {});

  return privateJson({
    ok: true,
    request: { id: row.id, status: row.status, amount },
    note: "Awaiting second admin approval",
  });
}

/** Atomically approve or reject — dual approval enforced inside DB transaction. */
export async function PATCH(req: Request) {
  const { session, error } = await adminGate();
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  const decision = String(body.decision || "").toUpperCase();
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 200) : undefined;
  const ip = getClientIp(req);

  if (!id) {
    return privateJson({ error: "id required" }, { status: 400 });
  }

  const row = await prisma.walletCreditRequest.findUnique({ where: { id } });
  if (!row || row.status !== "PENDING") {
    return privateJson({ error: "Request not pending" }, { status: 400 });
  }

  if (decision === "REJECT") {
    const claimed = await prisma.walletCreditRequest.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "REJECTED", rejectedBy: session!.userId, note },
    });
    if (claimed.count !== 1) {
      return privateJson({ error: "Request already processed" }, { status: 409 });
    }
    await writeAudit({
      actorId: session!.userId,
      action: "WALLET_CREDIT_REJECT",
      entityType: "WalletCreditRequest",
      entityId: id,
      ip,
      after: { status: "REJECTED", note },
    });
    await invalidate(CacheTags.admin, true).catch(() => {});
    return privateJson({ ok: true, status: "REJECTED" });
  }

  if (decision !== "APPROVE") {
    return privateJson(
      { error: "decision must be APPROVE or REJECT" },
      { status: 400 }
    );
  }

  // Dual approval: force bypass only allowed in local development.
  const force = body.force === true && process.env.NODE_ENV === "development";
  if (row.requestedBy === session!.userId && !force) {
    return privateJson(
      {
        error: "Dual approval required — a different admin must approve",
        code: "DUAL_APPROVAL",
      },
      { status: 409 }
    );
  }
  if (row.userId === session!.userId) {
    return privateJson(
      { error: "Cannot approve a credit to your own account" },
      { status: 403 }
    );
  }

  const amount = Number(row.amount);
  const orderRef = makeOrderRef();
  const deterministicIdem = `adm_credit:${id}`;

  const outcome = await runWalletTransaction(
    async (db) => {
      const claimed = await db.walletCreditRequest.updateMany({
        where: {
          id,
          status: "PENDING",
          ...(force ? {} : { requestedBy: { not: session!.userId! } }),
        },
        data: {
          status: "APPROVED",
          approvedBy: session!.userId,
          note,
        },
      });
      if (claimed.count !== 1) {
        return { claimed: false as const };
      }

      const tx = await db.transaction.create({
        data: {
          userId: row.userId,
          service: "WALLET_FUND",
          status: "DELIVERED",
          amount,
          idempotencyKey: deterministicIdem,
          orderRef,
          deliveredAt: new Date(),
          meta: JSON.stringify({ manual: true, creditRequestId: id }),
          statusTrail: JSON.stringify([
            {
              at: new Date().toISOString(),
              status: "DELIVERED",
              note: "Manual credit approved",
            },
          ]),
        },
      });

      const balance = await creditWalletInTx(db, {
        userId: row.userId,
        amount,
        transactionId: tx.id,
        memo: `Manual credit · ${row.reason}`,
      });

      return { claimed: true as const, txId: tx.id, balance };
    },
    [row.userId]
  );

  if (!outcome.claimed) {
    return privateJson({ error: "Request already processed" }, { status: 409 });
  }

  await writeAudit({
    actorId: session!.userId,
    action: "WALLET_CREDIT_APPROVE",
    entityType: "WalletCreditRequest",
    entityId: id,
    ip,
    after: { amount, balance: outcome.balance, orderRef },
  });

  await prisma.notification
    .create({
      data: {
        userId: row.userId,
        transactionId: outcome.txId,
        title: "Wallet credited",
        body: `₦${amount.toLocaleString("en-NG")} manual credit · ${orderRef}`,
        channel: "IN_APP",
      },
    })
    .catch(() => {});
  await invalidate([CacheTags.notifications(row.userId), CacheTags.admin], true).catch(
    () => {}
  );

  return privateJson({
    ok: true,
    status: "APPROVED",
    orderRef,
    balance: outcome.balance,
  });
}
