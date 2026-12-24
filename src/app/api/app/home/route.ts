import { loadHome } from "@/lib/customer/home";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** The phone app's home screen. */
export async function GET() {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  return privateJson(await loadHome(session.userId));
}
