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
import { getSupportWhatsApp } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata = createPublicMetadata({
  title: "Support",
  description:
    "Get help with an DataGrid order, wallet payment, receipt or account through our customer-support channel.",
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

  return (
    <div className="min-h-screen bg-canvas">
      <SupportClient phone={await getSupportWhatsApp()} />
    </div>
  );
}
