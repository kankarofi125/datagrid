import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { privateJson } from "@/lib/http-cache";
import { offSale, readPricingRules, serviceOff } from "@/lib/pricing/quote";
import { checkRateLimit } from "@/lib/rate-limit";
import { vtuRouter } from "@/lib/vtu/router";

/** No point checking a meter or smartcard for something that cannot be paid for now. */
async function notSold(service: "ELECTRICITY" | "CABLE", code: string) {
  const [rules, biller] = await Promise.all([
    readPricingRules(),
    prisma.biller.findUnique({ where: { code }, select: { name: true, isActive: true } }),
  ]);
  const off =
    serviceOff(rules, service) ??
    (biller?.isActive === false ? offSale(`${biller.name} is not available right now.`) : null);
  return off && privateJson({ error: off.error, code: off.code }, { status: off.status });
}

export async function POST(req: Request) {
  const session = await requireUser();
  if (!session?.userId) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = await checkRateLimit(`vtu-validate:${session.userId}`, {
    limit: 20,
    windowSec: 300,
  });
  if (!rl.allowed) {
    return privateJson(
      { error: "Too many validation checks. Wait a moment and try again." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const type = String(body.type || "").toUpperCase();

  if (type === "METER") {
    const disco = String(body.disco || body.billerCode || "").trim().toUpperCase();
    const meter = String(body.meter || "").replace(/\D/g, "");
    const rawMeterType = String(body.meterType || "").toLowerCase();
    if (!disco) {
      return privateJson({ error: "Select an electricity DisCo" }, { status: 400 });
    }
    if (!/^\d{10,16}$/.test(meter)) {
      return privateJson(
        { error: "Meter / account number must be 10–16 digits" },
        { status: 400 }
      );
    }
    const off = await notSold("ELECTRICITY", disco);
    if (off) return off;
    const result = await vtuRouter.validateMeter({
      disco,
      meter,
      meterType: rawMeterType === "postpaid" ? "postpaid" : "prepaid",
    });
    if (!result.success) {
      return privateJson(
        { error: result.error || "Invalid meter" },
        { status: 400 }
      );
    }
    return privateJson({
      ok: true,
      customerName: result.customerName,
      provider: result.providerCode,
    });
  }

  if (type === "IUC") {
    const biller = String(body.billerCode || body.biller || "").trim().toUpperCase();
    const smartCard = String(body.smartCard || "").replace(/\D/g, "");
    if (!biller) {
      return privateJson({ error: "Select a cable TV provider" }, { status: 400 });
    }
    if (!/^\d{10,16}$/.test(smartCard)) {
      return privateJson(
        { error: "Smartcard / IUC number must be 10–16 digits" },
        { status: 400 }
      );
    }
    const off = await notSold("CABLE", biller);
    if (off) return off;
    const result = await vtuRouter.validateIUC({
      biller,
      smartCard,
    });
    if (!result.success) {
      return privateJson(
        { error: result.error || "Invalid IUC" },
        { status: 400 }
      );
    }
    return privateJson({
      ok: true,
      customerName: result.customerName,
      provider: result.providerCode,
    });
  }

  return privateJson({ error: "Unknown validation type" }, { status: 400 });
}
