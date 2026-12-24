import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";
import { priceList } from "@/lib/pricing/list";

/** What this customer pays now, and what is on sale. Never cached: they pay what they see. */
export async function GET() {
  const session = await requireUser({ allowWithoutPin: true });
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });
  return privateJson(await priceList(session.role ?? "USER"));
}
