import { redirect } from "next/navigation";
import { SupportClient } from "@/components/marketing/SupportClient";
import {
  getRequestHostFromHeaders,
  getSession,
  isLoggedInIdle,
  isStaffRole,
} from "@/lib/auth/session";
import { resolveAppDestination } from "@/lib/domains";
import { createPublicMetadata } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata = createPublicMetadata({
  title: "DataGrid Support",
  description:
    "Get help with a DataGrid order, wallet payment, receipt or account through our customer-support channel.",
  path: "/support",
  keywords: ["DataGrid support", "DataGrid customer service", "VTU support Nigeria"],
});

export default async function PublicSupportPage() {
  const [session, host] = await Promise.all([
    getSession(),
    getRequestHostFromHeaders(),
  ]);

  // Authenticated customers never get stranded on the public marketing page
  // or bounced to a login wall — route straight to the signed-in Support Center.
  if (
    session.isLoggedIn &&
    session.userId &&
    !session.adminUsername &&
    !isStaffRole(session.role) &&
    !isLoggedInIdle(session)
  ) {
    redirect(resolveAppDestination("/help", host));
  }

  const phone = process.env.NEXT_PUBLIC_WHATSAPP || "2348000000000";
  return (
    <div className="min-h-screen bg-paper">
      <SupportClient phone={phone} />
    </div>
  );
}
