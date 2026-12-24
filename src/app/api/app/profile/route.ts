import { loadProfile } from "@/lib/customer/profile";
import { requireUser } from "@/lib/auth/session";
import { privateJson } from "@/lib/http-cache";

/** The phone app's profile screen. */
export async function GET() {
  const session = await requireUser();
  if (!session?.userId) return privateJson({ error: "Unauthorized" }, { status: 401 });

  const profile = await loadProfile(session.userId);
  return profile
    ? privateJson(profile)
    : privateJson({ error: "Not found" }, { status: 404 });
}
