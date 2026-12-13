import { clearLoggedInSession, openRouteSession } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { session, applyCookies } = await openRouteSession(req);
  await clearLoggedInSession(session);
  session.destroy();

  const res = applyCookies(privateJson({ ok: true }));
  res.headers.set("Clear-Site-Data", '"cache"');
  return res;
}
