import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { decryptIdentityRecord } from "@/lib/identity/vault-crypto";
import type { IdentityVerificationResult } from "@/lib/identity/prembly";

export async function GET(
  _req: Request,
  context: { params: Promise<{ orderRef: string }> }
) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const { orderRef } = await context.params;
  const cleanRef = String(orderRef || "").trim();
  if (!cleanRef) {
    return privateJson({ error: "Order reference required" }, { status: 400 });
  }

  const row = await prisma.identityRetrieval.findFirst({
    where: { orderRef: cleanRef, userId: session.userId },
  });
  if (!row) {
    return privateJson(
      { error: "Saved retrieval not found" },
      { status: 404 }
    );
  }

  const record = decryptIdentityRecord<IdentityVerificationResult["record"]>(
    row.encryptedPayload
  );
  if (!record) {
    return privateJson(
      { error: "Saved retrieval data could not be opened" },
      { status: 500 }
    );
  }

  return privateJson({
    ok: true,
    supportsPremium: row.supportsPremium,
    amountPaid: Number(row.amountPaid),
    maskedIdentifier: row.maskedIdentifier,
    slip: {
      orderRef: row.orderRef,
      reference: row.reference,
      serviceCode: row.serviceCode,
      serviceName: row.serviceName,
      sandboxMode: row.sandboxMode,
      verified: row.verified,
      issuedAt: row.createdAt.toISOString(),
      subjectName: row.subjectName,
      record,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ orderRef: string }> }
) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const { orderRef } = await context.params;
  const cleanRef = String(orderRef || "").trim();
  if (!cleanRef) {
    return privateJson({ error: "Order reference required" }, { status: 400 });
  }

  await prisma.identityRetrieval.deleteMany({
    where: { orderRef: cleanRef, userId: session.userId },
  });

  return privateJson({ ok: true });
}
