import { getSession } from "@/lib/auth/session";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { DashboardMobile } from "@/components/dashboard/DashboardMobile";
import { DashboardDesktop } from "@/components/dashboard/DashboardDesktop";
import { RefreshWhenEnded } from "@/components/history/RefreshWhenEnded";
import { Arrived } from "@/components/motion/Arrived";
import { loadHome } from "@/lib/customer/home";
import { parseRules } from "@/lib/pricing/rules";
import type { DashboardProps } from "@/components/dashboard/types";

export default async function DashboardPage() {
  const session = await getSession();

  let props: DashboardProps = {
    name: "Member",
    phone: "",
    balance: 0,
    recentTx: [],
    repeatTx: [],
    networks: [],
    services: parseRules(null).services,
    quickPlans: [],
    beneficiaries: [],
    spend: {
      monthlyTotal: 0,
      commissionBalance: 0,
      dataPct: 0,
      powerPct: 0,
      otherPct: 0,
      sparkline: [0, 0, 0, 0, 0, 0, 0],
    },
  };

  if (session.userId) {
    try {
      props = await loadHome(session.userId);
    } catch {
      /* ignore transient DB errors */
    }
  }

  return (
    <>
      <Arrived />
      <RefreshWhenEnded orders={props.recentTx} />
      <MobileOnly>
        <DashboardMobile {...props} />
      </MobileOnly>
      <DesktopOnly>
        <DashboardDesktop {...props} />
      </DesktopOnly>
    </>
  );
}
