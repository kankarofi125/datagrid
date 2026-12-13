import { notFound } from "next/navigation";
import { TopUtilityStrip } from "@/components/layout/TopUtilityStrip";
import { NetworkRateClient } from "@/components/marketing/NetworkRateClient";
import { createPublicMetadata } from "@/lib/site";

const VALID_NETWORKS: Record<string, string> = {
  mtn: "MTN",
  airtel: "AIRTEL",
  glo: "GLO",
  "9mobile": "9MOBILE",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ network: string }>;
}) {
  const { network } = await params;
  const slug = network.toLowerCase();
  const n = VALID_NETWORKS[slug];
  if (!n) {
    return {
      title: "Network not found",
      robots: { index: false, follow: false },
    };
  }
  return createPublicMetadata({
    title: `${n} Data Plans & Prices in Nigeria`,
    description: `Compare and buy ${n} data plans online in Nigeria with secure checkout, clear pricing and fast delivery on DataGrid.`,
    path: `/rates/${slug}`,
    keywords: [
      `${n} data plans`,
      `${n} data prices Nigeria`,
      `buy ${n} data online`,
      `cheap ${n} data`,
    ],
  });
}

export default async function NetworkRatePage({
  params,
}: {
  params: Promise<{ network: string }>;
}) {
  const { network } = await params;
  const n = VALID_NETWORKS[network.toLowerCase()];
  if (!n) notFound();

  return (
    <div className="min-h-screen bg-paper">
      <TopUtilityStrip />
      <NetworkRateClient network={n} />
    </div>
  );
}
