import { hasMore, loadActivity, loadActivityPage } from "@/lib/customer/activity";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** The phone app's activity screen, fifty orders at a time: `after` is the last one it has. */
export async function GET(req: Request) {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const after = new URL(req.url).searchParams.get("after")?.slice(0, 64);
  const rows = after
    ? await loadActivityPage(session.userId, after)
    : await loadActivity(session.userId);
  return privateJson({ orders: rows, more: hasMore(rows) });
}
