import { AboutClient } from "@/components/marketing/AboutClient";
import { createPublicMetadata } from "@/lib/site";

export const metadata = createPublicMetadata({
  title: "About",
  description:
    "How DataGrid handles airtime, data and bill payments in Nigeria: wallet records, backup providers, PIN security and receipts for every order.",
  path: "/about",
  keywords: ["about DataGrid", "VTU Nigeria", "DataGrid Nigeria"],
});

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <AboutClient />
    </div>
  );
}
