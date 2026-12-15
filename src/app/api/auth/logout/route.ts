import { after } from "next/server";
import { revokeMobileToken } from "@/lib/auth/mobile-token";
import {
  openRouteSession,
  revokeSessionId,
  sessionOptions,
} from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  const mobileToken = m?.[1]?.trim().startsWith("dgm_")
    ? m[1].trim()
    : null;

  const { session, applyCookies } = await openRouteSession(req);
  const sid = session.sid;
  session.destroy();

  // Revoke session ID & mobile token asynchronously so logout returns immediately
  // without stalling on Redis or blocking navigation with Clear-Site-Data disk purges.
  if (sid || mobileToken) {
    after(async () => {
      if (sid) await revokeSessionId(sid).catch(() => {});
      if (mobileToken) await revokeMobileToken(mobileToken).catch(() => {});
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
