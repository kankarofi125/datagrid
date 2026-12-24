import { getSession } from "@/lib/auth/session";
import { HistoryViews, type HistoryRow } from "@/components/history/HistoryViews";
import { loadActivity } from "@/lib/customer/activity";

export default async function HistoryPage() {
  const session = await getSession();
  let rows: HistoryRow[] = [];

  if (session.isLoggedIn && session.userId) {
    try {
      rows = await loadActivity(session.userId);
    } catch {
      /* empty */
    }
  }

  return <HistoryViews rows={rows} />;
}
