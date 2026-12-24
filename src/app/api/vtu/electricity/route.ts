import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { agreedAmount } from "@/lib/pricing/quote";
import { purchaseElectricity } from "@/lib/transactions/purchase-bills";

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const rawMeterType = String(body.meterType || "").toLowerCase();
  const result = await purchaseElectricity({
    userId: session.userId,
    billerCode: String(body.billerCode || body.disco || ""),
    meter: String(body.meter || ""),
    meterType: rawMeterType === "postpaid" ? "postpaid" : "prepaid",
    amount: Number(body.amount || 0),
    expectedAmount: agreedAmount(body.expectedAmount),
    pin: String(body.pin || ""),
    customerName: body.customerName ? String(body.customerName) : undefined,
    idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: "code" in result ? result.code : undefined,
        attemptsLeft: "attemptsLeft" in result ? result.attemptsLeft : undefined,
        retryAfterSec: "retryAfterSec" in result ? result.retryAfterSec : undefined,
        amount: "amount" in result ? result.amount : undefined,
        transaction: "transaction" in result ? result.transaction : undefined,
        balance: "balance" in result ? result.balance : undefined,
      },
      { status: result.status }
    );
  }

  return NextResponse.json({
    ok: true,
    transaction: result.transaction,
    balance: "balance" in result ? result.balance : undefined,
    replayed: "replayed" in result ? result.replayed : undefined,
  });
}
