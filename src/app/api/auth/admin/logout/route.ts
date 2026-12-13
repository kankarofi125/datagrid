import { clearLoggedInSession, getSession } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

export async function POST() {
  const session = await getSession();
  await clearLoggedInSession(session);
  session.destroy();

  const res = privateJson({ ok: true });
  res.headers.set("Clear-Site-Data", '"cache"');
  return res;
}
