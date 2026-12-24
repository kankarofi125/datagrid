import { loadInsights } from "@/lib/customer/insights";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** The phone app's spending insights. */
export async function GET() {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  return privateJson(await loadInsights(session.userId));
}
