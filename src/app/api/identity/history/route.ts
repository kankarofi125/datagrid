import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await prisma.identityRetrieval.findMany({
    where: { userId: session.userId },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: {
      id: true,
      orderRef: true,
      serviceCode: true,
      serviceName: true,
      maskedIdentifier: true,
      subjectName: true,
      reference: true,
      verified: true,
      sandboxMode: true,
      supportsPremium: true,
      amountPaid: true,
      createdAt: true,
    },
  });

  return privateJson({
    ok: true,
    items: rows.map((row) => ({
      id: row.id,
      orderRef: row.orderRef,
      serviceCode: row.serviceCode,
      serviceName: row.serviceName,
      maskedIdentifier: row.maskedIdentifier,
      subjectName: row.subjectName,
      reference: row.reference,
      verified: row.verified,
      sandboxMode: row.sandboxMode,
      supportsPremium: row.supportsPremium,
      amountPaid: Number(row.amountPaid),
      createdAt: row.createdAt.toISOString(),
    })),
  });
}
