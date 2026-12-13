import { revokeMobileToken } from "@/lib/auth/mobile-token";
import { clearLoggedInSession, getSession } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (m?.[1]?.trim().startsWith("dgm_")) {
    await revokeMobileToken(m[1].trim()).catch(() => {});
  }

  const session = await getSession();
  await clearLoggedInSession(session);
  session.destroy();

  const res = privateJson({ ok: true });
  res.headers.set("Clear-Site-Data", '"cache"');
  return res;
}
