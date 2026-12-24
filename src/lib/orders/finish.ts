import type { Transaction } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { VTUResult } from "@/lib/vtu/types";
import { getWalletBalance } from "@/lib/wallet/service";
import type { CheckState } from "./decide";
import { deliverOrder, holdOrder, isOpen, needsCode, refundOrder } from "./settle";

export function sanitizeCustomerError(err?: string): string {
  if (!err) return "Delivery failed — wallet refunded";
  if (/cost\s*₦|exceeds charged|APIKey|UserID|token=/i.test(err)) {
    return "Delivery could not be completed — wallet refunded";
  }
  return err.slice(0, 220);
}

async function save(
  order: Transaction,
  result: VTUResult & { providerCode: string },
  opts: { notice?: boolean }
): Promise<{ order: Transaction; balance?: number | null }> {
  const provider = await prisma.provider.findUnique({
    where: { code: result.providerCode },
    select: { id: true },
  });
  const facts = {
    providerId: provider?.id ?? null,
    providerRef: result.providerRef ?? null,
    providerMeta: result.raw ? JSON.stringify(result.raw) : null,
  };
  if (result.success) {
    const token = result.token || result.pin || null;
    const customerName = result.customerName || order.customerName;
    if (needsCode({ ...order, token })) {
      // Not of any use to the buyer yet, so the provider is asked for the code first.
      const check: CheckState = { asked: 0, missing: 0, delivered: true };
      const providerMeta = JSON.stringify({ ...(result.raw as object), costNgn: result.costNgn, check });
      return holdOrder(order, { ...facts, customerName, providerMeta });
    }
    return deliverOrder(
      order,
      {
        ...facts,
        token,
        cost: result.costNgn ?? null,
        customerName,
        note: result.providerRef || result.providerCode,
      },
      opts
    );
  }
  if (result.ambiguous || result.retryable === false) {
    // With nothing saved here, the order would look as if it were still being bought.
    const providerMeta = facts.providerMeta ?? JSON.stringify({ status: "pending" });
    return holdOrder(order, { ...facts, providerMeta });
  }
  // The buyer is told right away, so a notice would only repeat it.
  return refundOrder(order, { ...facts, reason: sanitizeCustomerError(result.error) }, { notice: false });
}

/**
 * Saves how a purchase went. Someone else can have ended the order in the meantime, so go
 * by the status of the order that comes back, not by the result that went in. `balance` is
 * what is in the wallet now that the order did not go through.
 */
export async function finishOrder(
  order: Transaction,
  result: VTUResult & { providerCode: string },
  opts: { notice?: boolean } = {}
): Promise<{ order: Transaction; balance: number | null }> {
  const { order: done, balance = null } = await save(order, result, opts);
  const wentThrough = isOpen(done) || done.status === "DELIVERED";
  return {
    order: done,
    balance: wentThrough ? null : balance ?? (await getWalletBalance(done.userId!)),
  };
}
