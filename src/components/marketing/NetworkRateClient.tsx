import { RateBoard } from "@/components/landing/RateBoard";
import { MarketingPage } from "@/components/marketing/MarketingChrome";
import { CARRIERS } from "@/components/marketing/parts";
import { PricesHead } from "@/components/marketing/RatesClient";

const CODE_ALIASES: Record<string, string> = {
  "9MOBILE": "NINEMOBILE",
  ETISALAT: "NINEMOBILE",
};

export function NetworkRateClient({ network }: { network: string }) {
  const code = CODE_ALIASES[network.toUpperCase()] || network.toUpperCase();
  const current = CARRIERS.find((c) => c.code === code);

  return (
    <MarketingPage backTo="/rates" backLabel="Back to all prices">
      <PricesHead title={`${current?.name ?? network} data prices`} current={current?.slug} />
      {/* Keyed: moving between networks must reset the board's initial network. */}
      <RateBoard key={code} lockedNetwork={code} />
    </MarketingPage>
  );
}
