import AirtimeService from "@/components/services/AirtimeService";
import CableService from "@/components/services/CableService";
import DataService from "@/components/services/DataService";
import ElectricityService from "@/components/services/ElectricityService";
import ExamPinsService from "@/components/services/ExamPinsService";
import IdentityService from "@/components/services/IdentityService";
import { ServiceHubNav } from "@/components/services/ServiceHubNav";
import {
  SERVICE_OPTIONS,
  type ServiceKey,
} from "@/components/services/service-options";
import { getSession } from "@/lib/auth/session";
import { toLocalPhone } from "@/lib/phone";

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
  const session = await getSession();
  const selfPhone = toLocalPhone(session.phone || "") || undefined;

  return (
    <>
      <ServiceHubNav active={active} />
      {active === "data" && (
        <DataService
          key={`${params.phone || ""}:${params.planId || ""}`}
          initialPhone={params.phone}
          initialPlanId={params.planId}
          selfPhone={selfPhone}
        />
      )}
      {active === "airtime" && (
        <AirtimeService
          key={`${params.phone || ""}:${params.amount || ""}`}
          initialPhone={params.phone}
          initialAmount={params.amount}
          selfPhone={selfPhone}
        />
      )}
      {active === "electricity" && <ElectricityService />}
      {active === "cable" && <CableService />}
      {active === "pins" && <ExamPinsService />}
      {active === "identity" && (
        <IdentityService selfPhone={selfPhone} initialCode={params.code} />
      )}
    </>
  );
}
