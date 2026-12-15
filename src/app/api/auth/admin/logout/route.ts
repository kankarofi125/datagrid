import { after } from "next/server";
import {
  appendClearAdminSessionCookies,
  openAdminRouteSession,
  revokeSessionId,
} from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { session, applyCookies } = await openAdminRouteSession(req);
  const sid = session.sid;
  session.destroy();

  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }

  const res = applyCookies(privateJson({ ok: true }));
  appendClearAdminSessionCookies(res);
  return res;
}
