import { NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { checkWaitingOrders } from "@/lib/orders/watch";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Asks the providers about every order still waiting for its outcome, and delivers or
 * refunds each one on the answer. Visits to the site do the same all day long
 * (`keepOrdersMoving`), so this only matters when there were none.
 */
export async function GET(req: Request) {
  const denied = authorizeCron(req);
  if (denied) return denied;

  const round = await checkWaitingOrders({ budgetMs: 45_000 });
  return NextResponse.json({ ok: true, ...round, at: new Date().toISOString() });
}
