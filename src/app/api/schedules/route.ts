import { requireUser } from "@/lib/auth/session";
import { verifyTransactionPinWithLockout } from "@/lib/auth/verify-tx-pin";
import { prisma } from "@/lib/db";
import { computeNextRun } from "@/lib/schedules";
import { detectNetwork, toLocalPhone } from "@/lib/phone";
import { MAX_AIRTIME_NGN, parseStrictAmount } from "@/lib/money";
import type { ScheduleFrequency, TxService } from "@prisma/client";
import { cached, CacheKeys, CacheTags, CacheTTL, invalidate } from "@/lib/cache";
import { privateJson } from "@/lib/http-cache";
import { quoteAirtime, quotePlan, readPricingRules } from "@/lib/pricing/quote";
import { withUserLocked } from "@/lib/user-lock";

const MAX_SCHEDULES_PER_USER = 10;
/** The same schedule again within this time is a repeated tap or a retry, not a second one. */
const REPEAT_MS = 2 * 60 * 1000;

export async function GET() {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await cached(
    CacheKeys.schedules(session.userId),
    async () => {
      const rows = await prisma.scheduledTopUp.findMany({
        where: { userId: session.userId },
        include: { plan: true },
        orderBy: { nextRunAt: "asc" },
      });

      return {
        schedules: rows.map((schedule) => ({
          id: schedule.id,
          service: schedule.service,
          phone: schedule.phone,
          networkCode: schedule.networkCode,
          planId: schedule.planId,
          planName: schedule.plan?.name,
          amount: schedule.amount != null ? Number(schedule.amount) : null,
          frequency: schedule.frequency,
          dayOfWeek: schedule.dayOfWeek,
          hourWat: schedule.hourWat,
          minuteWat: schedule.minuteWat,
          nextRunAt: schedule.nextRunAt,
          lastRunAt: schedule.lastRunAt,
          isActive: schedule.isActive,
        })),
      };
    },
    { ttl: CacheTTL.user, tags: [CacheTags.schedules(session.userId)] }
  );

  return privateJson(data);
}

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, pinHash: true, isActive: true, role: true },
  });
  if (!user || !user.isActive) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  // Require transaction PIN when creating automated wallet debits.
  const pin = String(body.pin || "");
  const pinCheck = await verifyTransactionPinWithLockout(
    user.id,
    pin,
    user.pinHash
  );
  if (!pinCheck.ok) {
    return privateJson(
      {
        error:
          pinCheck.code === "PIN_LOCKED" || pinCheck.code === "PIN_INVALID"
            ? pinCheck.error
            : "Enter your transaction PIN to create a scheduled top-up.",
        code: pinCheck.code,
        attemptsLeft: pinCheck.attemptsLeft,
        retryAfterSec: pinCheck.retryAfterSec,
      },
      { status: pinCheck.status }
    );
  }

  const local = toLocalPhone(String(body.phone || ""));
  if (!local) {
    return privateJson({ error: "Invalid phone" }, { status: 400 });
  }

  const service = String(body.service || "DATA").toUpperCase() as TxService;
  if (service !== "DATA" && service !== "AIRTIME") {
    return privateJson(
      { error: "Only DATA and AIRTIME schedules supported" },
      { status: 400 }
    );
  }

  const frequency = String(body.frequency || "WEEKLY").toUpperCase() as ScheduleFrequency;
  if (!["DAILY", "WEEKLY", "MONTHLY"].includes(frequency)) {
    return privateJson({ error: "Invalid frequency" }, { status: 400 });
  }

  const rawHour = Number(body.hourWat ?? 18);
  const rawMin = Number(body.minuteWat ?? 0);
  const rawDow = body.dayOfWeek != null ? Number(body.dayOfWeek) : 5;
  if (
    !Number.isInteger(rawHour) ||
    rawHour < 0 ||
    rawHour > 23 ||
    !Number.isInteger(rawMin) ||
    rawMin < 0 ||
    rawMin > 59 ||
    !Number.isInteger(rawDow) ||
    rawDow < 0 ||
    rawDow > 6
  ) {
    return privateJson({ error: "Invalid schedule time" }, { status: 400 });
  }
  const hourWat = rawHour;
  const minuteWat = rawMin;
  const dayOfWeek = rawDow;

  let resolvedPlanId: string | null = null;
  let resolvedNetworkCode: string | null = body.networkCode
    ? String(body.networkCode).trim().toUpperCase().slice(0, 20)
    : null;
  let resolvedAmount: number | null = null;
  const rules = await readPricingRules();

  if (service === "DATA") {
    const planId = String(body.planId || "").trim();
    if (!planId) {
      return privateJson(
        { error: "planId required for data schedule" },
        { status: 400 }
      );
    }
    const plan = await prisma.plan.findFirst({
      where: { id: planId },
      include: { network: true },
    });
    if (!plan) {
      return privateJson({ error: "Select a valid active data plan" }, { status: 400 });
    }
    const quote = quotePlan(rules, plan, user.role);
    if (!quote.ok) {
      return privateJson({ error: quote.error, code: quote.code }, { status: quote.status });
    }
    resolvedPlanId = plan.id;
    resolvedNetworkCode = plan.network.code.toUpperCase();
  } else {
    const amount = parseStrictAmount(body.amount, {
      min: 100,
      max: MAX_AIRTIME_NGN,
    });
    if (amount === null) {
      return privateJson(
        {
          error: `Airtime amount must be between ₦100 and ₦${MAX_AIRTIME_NGN.toLocaleString("en-NG")}`,
        },
        { status: 400 }
      );
    }
    const quote = quoteAirtime(rules, {
      networkCode: resolvedNetworkCode || detectNetwork(local) || "MTN",
      value: amount,
      role: user.role,
    });
    if (!quote.ok) {
      return privateJson({ error: quote.error, code: quote.code }, { status: quote.status });
    }
    resolvedAmount = amount;
  }

  const nextRunAt = computeNextRun({
    frequency,
    dayOfWeek: frequency === "WEEKLY" ? dayOfWeek : null,
    hourWat,
    minuteWat,
  });

  const wanted = {
    userId: user.id,
    service,
    phone: local,
    networkCode: resolvedNetworkCode,
    planId: resolvedPlanId,
    amount: resolvedAmount,
    frequency,
    dayOfWeek: frequency === "WEEKLY" ? dayOfWeek : null,
    hourWat,
    minuteWat,
    isActive: true,
  };
  const row = await withUserLocked(user.id, async (tx) => {
    // Before the limit: a repeat adds nothing, so it is fine with ten schedules as well.
    const same = await tx.scheduledTopUp.findFirst({
      where: { ...wanted, createdAt: { gt: new Date(Date.now() - REPEAT_MS) } },
      include: { plan: true },
    });
    if (same) return same;
    const count = await tx.scheduledTopUp.count({ where: { userId: user.id } });
    if (count >= MAX_SCHEDULES_PER_USER) return null;
    return tx.scheduledTopUp.create({ data: { ...wanted, nextRunAt }, include: { plan: true } });
  });
  if (!row) {
    return privateJson(
      { error: `Maximum of ${MAX_SCHEDULES_PER_USER} schedules per account` },
      { status: 400 }
    );
  }
  await invalidate(CacheTags.schedules(session.userId), true);

  return privateJson({
    schedule: {
      id: row.id,
      service: row.service,
      phone: row.phone,
      planName: row.plan?.name,
      amount: row.amount != null ? Number(row.amount) : null,
      frequency: row.frequency,
      dayOfWeek: row.dayOfWeek,
      hourWat: row.hourWat,
      minuteWat: row.minuteWat,
      nextRunAt: row.nextRunAt,
      isActive: row.isActive,
    },
  });
}

export async function PATCH(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "").trim();
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  const existing = await prisma.scheduledTopUp.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return privateJson({ error: "Schedule not found" }, { status: 404 });
  }

  const nextActive =
    body.isActive != null ? Boolean(body.isActive) : existing.isActive;
  const reEnabling = !existing.isActive && nextActive;

  // Recompute nextRunAt in the future whenever a paused schedule is re-enabled.
  const nextRunAt = reEnabling
    ? computeNextRun({
        frequency: existing.frequency,
        dayOfWeek: existing.dayOfWeek,
        hourWat: existing.hourWat,
        minuteWat: existing.minuteWat,
      })
    : undefined;

  await prisma.scheduledTopUp.updateMany({
    where: { id, userId: session.userId },
    data: {
      isActive: nextActive,
      ...(nextRunAt ? { nextRunAt } : {}),
    },
  });
  await invalidate(CacheTags.schedules(session.userId), true);

  return privateJson({ ok: true, nextRunAt });
}

export async function DELETE(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return privateJson({ error: "id required" }, { status: 400 });

  await prisma.scheduledTopUp.deleteMany({
    where: { id, userId: session.userId },
  });
  await invalidate(CacheTags.schedules(session.userId), true);
  return privateJson({ ok: true });
}
