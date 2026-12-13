import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { checkRateLimit } from "@/lib/rate-limit";
import { vtuRouter } from "@/lib/vtu/router";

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
    const rawMeterType = String(body.meterType || "").toLowerCase();
    const result = await vtuRouter.validateMeter({
      disco: String(body.disco || body.billerCode || ""),
      meter: String(body.meter || "").replace(/\D/g, ""),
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
    const result = await vtuRouter.validateIUC({
      biller: String(body.billerCode || ""),
      smartCard: String(body.smartCard || ""),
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
