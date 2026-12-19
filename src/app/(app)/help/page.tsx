import { AppSupportCenter } from "@/components/support/AppSupportCenter";

export default function AppHelpPage() {
  const phone = process.env.NEXT_PUBLIC_WHATSAPP || "2348000000000";
  return <AppSupportCenter whatsappPhone={phone} />;
}
