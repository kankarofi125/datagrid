import { AppSupportCenter } from "@/components/support/AppSupportCenter";
import { getSupportWhatsApp } from "@/lib/support";

export default async function AppHelpPage() {
  return <AppSupportCenter whatsappPhone={await getSupportWhatsApp()} />;
}
