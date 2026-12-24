import { prisma } from "@/lib/db";
import type { ScheduleFrequency } from "@prisma/client";
import { CacheTags, invalidate } from "@/lib/cache";
import { ORDER_ENDED } from "@/lib/receipt-text";

/** Add 1 calendar month in UTC without overflowing days 29–31 into the following month. */
function addMonthClamped(date: Date): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const nextMonthStart = new Date(Date.UTC(year, month + 1, 1));
  const lastDayOfNextMonth = new Date(
    Date.UTC(
      nextMonthStart.getUTCFullYear(),
      nextMonthStart.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfNextMonth);
  return new Date(
    Date.UTC(
      nextMonthStart.getUTCFullYear(),
      nextMonthStart.getUTCMonth(),
      clampedDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds()
    )
  );
}

/** Compute next run in WAT (Africa/Lagos = UTC+1, no DST) */
export function computeNextRun(opts: {
  frequency: ScheduleFrequency;
  dayOfWeek?: number | null;
  hourWat: number;
  minuteWat: number;
  from?: Date;
}): Date {
  const from = opts.from || new Date();
  const watOffsetMs = 60 * 60 * 1000;
  const watNow = new Date(from.getTime() + watOffsetMs);

  let candidate = new Date(watNow);
  candidate.setUTCHours(opts.hourWat, opts.minuteWat, 0, 0);

  if (opts.frequency === "DAILY") {
    if (candidate <= watNow) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
  } else if (opts.frequency === "WEEKLY") {
    const target = opts.dayOfWeek ?? 5;
    const current = candidate.getUTCDay();
    let add = (target - current + 7) % 7;
    if (add === 0 && candidate <= watNow) add = 7;
    candidate.setUTCDate(candidate.getUTCDate() + add);
  } else {
    if (candidate <= watNow) {
      candidate = addMonthClamped(candidate);
    }
  }

  return new Date(candidate.getTime() - watOffsetMs);
}

/**
 * Process due schedules with atomic claim-before-execute so concurrent cron
 * runs can never double-charge a user or double-deliver a top-up.
 */
export async function runDueSchedules(limit = 20) {
  const now = new Date();
  const due = await prisma.scheduledTopUp.findMany({
    where: { isActive: true, nextRunAt: { lte: now } },
    take: limit,
    orderBy: { nextRunAt: "asc" },
    include: { plan: true, user: true },
  });

  const results: { id: string; ok: boolean; error?: string; orderRef?: string }[] = [];

  for (const s of due) {
    const nextRun = computeNextRun({
      frequency: s.frequency,
      dayOfWeek: s.dayOfWeek,
      hourWat: s.hourWat,
      minuteWat: s.minuteWat,
      from: new Date(Date.now() + 60_000),
    });

    // Atomically claim this exact occurrence before any side effects.
    const claimed = await prisma.scheduledTopUp.updateMany({
      where: {
        id: s.id,
        isActive: true,
        nextRunAt: s.nextRunAt,
      },
      data: {
        lastRunAt: new Date(),
        nextRunAt: nextRun,
      },
    });
    if (claimed.count !== 1) {
      continue;
    }

    try {
      if (!s.user.isActive) {
        results.push({ id: s.id, ok: false, error: "Account suspended" });
        continue;
      }
      if (!s.user.pinHash) {
        results.push({ id: s.id, ok: false, error: "User has no PIN" });
        continue;
      }

      const occurrenceKey = `${s.userId}:sched:${s.id}:${s.nextRunAt.toISOString()}`;
      const { purchaseScheduled } = await import(
        "@/lib/transactions/purchase-scheduled"
      );
      const result = await purchaseScheduled({
        userId: s.userId,
        service: s.service === "AIRTIME" ? "AIRTIME" : "DATA",
        phone: s.phone,
        networkCode: s.networkCode || undefined,
        planId: s.planId || undefined,
        amount: s.amount != null ? Number(s.amount) : undefined,
        idempotencyKey: occurrenceKey,
      });

      if (result.ok && result.transaction) {
        results.push({
          id: s.id,
          ok: true,
          orderRef: result.transaction.orderRef,
        });
        await prisma.notification
          .create({
            data: {
              userId: s.userId,
              channel: "IN_APP",
              title:
                result.transaction.status === "PROCESSING"
                  ? "Scheduled top-up processing"
                  : "Scheduled top-up delivered",
              body: `${result.transaction.orderRef} · ${s.phone}`,
              transactionId: result.transaction.id,
            },
          })
          .catch(() => {});
      } else {
        results.push({ id: s.id, ok: false, error: result.error });
        const order = "transaction" in result ? result.transaction : undefined;
        let body = result.error || "Unknown error";
        if (order?.status === "REFUNDED") {
          const amount = order.amount.toLocaleString("en-NG");
          body = `${ORDER_ENDED.failed} ₦${amount} is back in your wallet. ${order.orderRef} · ${s.phone}`;
        } else if ("code" in result && result.code === "OFF_SALE") {
          body = `${result.error} You were not charged.`;
        }
        await prisma.notification
          .create({
            data: {
              userId: s.userId,
              channel: "IN_APP",
              title: "Scheduled top-up failed",
              body,
              transactionId: order?.id,
            },
          })
          .catch(() => {});
      }
    } catch (e) {
      results.push({
        id: s.id,
        ok: false,
        error: e instanceof Error ? e.message : "Error",
      });
    }

    await invalidate(
      [
        CacheTags.schedules(s.userId),
        CacheTags.notifications(s.userId),
        CacheTags.analytics,
        CacheTags.admin,
      ],
      true
    ).catch(() => {});
  }

  return results;
}
