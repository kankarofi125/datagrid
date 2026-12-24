import { CheckoutUnavailable } from "@/components/services/CheckoutLayout";
import AirtimeService from "@/components/services/AirtimeService";
import CableService from "@/components/services/CableService";
import DataService from "@/components/services/DataService";
import ElectricityService from "@/components/services/ElectricityService";
import ExamPinsService from "@/components/services/ExamPinsService";
import IdentityService from "@/components/services/IdentityService";
import { ServiceHub } from "@/components/services/ServiceHub";
import { ServiceHubNav } from "@/components/services/ServiceHubNav";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";
import { getSession } from "@/lib/auth/session";
import { toLocalPhone } from "@/lib/phone";
import { readPricingRules } from "@/lib/pricing/quote";

function isServiceKey(value: string | undefined): value is ServiceKey {
  return SERVICE_OPTIONS.some((service) => service.key === value);
}

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    service?: string;
    phone?: string;
    planId?: string;
    amount?: string;
    code?: string;
  }>;
}) {
  const params = await searchParams;
  const active: ServiceKey = isServiceKey(params.service) ? params.service : "data";
  const [session, rules] = await Promise.all([getSession(), readPricingRules()]);
  const off = SERVICE_OPTIONS.filter((s) => !rules.services[s.code]).map((s) => s.key);
  const isOff = off.includes(active);
  const selfPhone = toLocalPhone(session.phone || "") || undefined;

  // Nothing chosen yet. A link that carries a number, plan or amount goes straight to data, as before.
  if (!params.service && !params.phone && !params.planId && !params.amount) {
    return <ServiceHub off={off} />;
  }

  return (
    <>
      <ServiceHubNav active={active} off={off} />
      {/* Identity checks stay open for the slips already saved there. */}
      {isOff && active !== "identity" && (
        <CheckoutUnavailable
          title="Not available right now"
          text="This service is paused. Try again later, or pick another one above."
        />
      )}
      {!isOff && active === "data" && (
        <DataService
          key={`${params.phone || ""}:${params.planId || ""}`}
          initialPhone={params.phone}
          initialPlanId={params.planId}
          selfPhone={selfPhone}
        />
      )}
      {!isOff && active === "airtime" && (
        <AirtimeService
          key={`${params.phone || ""}:${params.amount || ""}`}
          initialPhone={params.phone}
          initialAmount={params.amount}
          selfPhone={selfPhone}
        />
      )}
      {!isOff && active === "electricity" && <ElectricityService />}
      {!isOff && active === "cable" && <CableService />}
      {!isOff && active === "pins" && <ExamPinsService />}
      {active === "identity" && (
        <IdentityService selfPhone={selfPhone} initialCode={params.code} />
      )}
    </>
  );
}
