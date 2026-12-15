import { after } from "next/server";
import {
  openRouteSession,
  revokeSessionId,
  sessionOptions,
} from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { session, applyCookies } = await openRouteSession(req);
  const sid = session.sid;
  session.destroy();

  if (sid) {
    after(async () => {
      await revokeSessionId(sid).catch(() => {});
    });
  }

  const res = applyCookies(privateJson({ ok: true }));
  const secureAttr = sessionOptions.cookieOptions?.secure ? "; Secure" : "";
  res.headers.set(
    "set-cookie",
    `${sessionOptions.cookieName}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; SameSite=Lax${secureAttr}`
  );
  return res;
}
