import type { TxService } from "@prisma/client";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { detectNetwork, toLocalPhone } from "@/lib/phone";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";

const ALLOWED_SERVICES = new Set<TxService>([
  "DATA",
  "AIRTIME",
  "ELECTRICITY",
  "CABLE",
  "EXAM_PIN",
]);
const MAX_BENEFICIARIES = 50;

export async function GET(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const rawService = searchParams.get("service")?.trim().toUpperCase() || null;
  if (rawService && !ALLOWED_SERVICES.has(rawService as TxService)) {
    return privateJson({ error: "Invalid service filter" }, { status: 400 });
  }
  const service = rawService as TxService | null;

  const data = await cached(
    CacheKeys.beneficiaries(session.userId, service),
    async () => {
      const rows = await prisma.beneficiary.findMany({
        where: {
          userId: session.userId,
          ...(service ? { service } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      });

      return {
        beneficiaries: rows.map((beneficiary) => ({
          id: beneficiary.id,
          label: beneficiary.label,
          phone: beneficiary.phone,
          networkCode: beneficiary.networkCode,
          service: beneficiary.service,
        })),
      };
    },
    {
      ttl: CacheTTL.user,
      tags: [CacheTags.beneficiaries(session.userId)],
    }
  );

  return privateJson(data);
}

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await prisma.beneficiary.count({
    where: { userId: session.userId },
  });
  if (count >= MAX_BENEFICIARIES) {
    return privateJson(
      { error: `Maximum of ${MAX_BENEFICIARIES} saved beneficiaries reached` },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const local = toLocalPhone(String(body.phone || ""));
  if (!local) {
    return privateJson({ error: "Invalid phone" }, { status: 400 });
  }
  const rawService = String(body.service || "DATA").trim().toUpperCase();
  if (!ALLOWED_SERVICES.has(rawService as TxService)) {
    return privateJson({ error: "Invalid service" }, { status: 400 });
  }
  const service = rawService as TxService;
  const label = String(body.label || local).trim().slice(0, 40) || local;
  const rawNetwork = body.networkCode
    ? String(body.networkCode).trim().toUpperCase().slice(0, 20)
    : detectNetwork(local);

  const b = await prisma.beneficiary.create({
    data: {
      userId: session.userId,
      label,
      phone: local,
      networkCode: rawNetwork || null,
      service,
    },
  });
  await invalidate(CacheTags.beneficiaries(session.userId), true);

  return privateJson({
    beneficiary: {
      id: b.id,
      label: b.label,
      phone: b.phone,
      networkCode: b.networkCode,
      service: b.service,
    },
  });
}

export async function DELETE(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  await prisma.beneficiary.deleteMany({
    where: { id, userId: session.userId },
  });
  await invalidate(CacheTags.beneficiaries(session.userId), true);
  return privateJson({ ok: true });
}
