import { TxService, TxStatus } from "@prisma/client";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { MobileOnly, DesktopOnly } from "@/components/layout/Responsive";
import { DashboardMobile } from "@/components/dashboard/DashboardMobile";
import { DashboardDesktop } from "@/components/dashboard/DashboardDesktop";
import { RefreshWhenEnded } from "@/components/history/RefreshWhenEnded";
import { Arrived } from "@/components/motion/Arrived";
import type { NetworkCode } from "@/lib/phone";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { faceValueOf } from "@/lib/receipt-text";
import { readPricingRules, rolePrice } from "@/lib/pricing/quote";
import { parseRules } from "@/lib/pricing/rules";
import type {
  DashboardBeneficiary,
  DashboardNetwork,
  DashboardProps,
  DashboardQuickPlan,
  DashboardSpendSummary,
  DashboardTx,
} from "@/components/dashboard/types";

const SPEND_SERVICES: TxService[] = [
  TxService.DATA,
  TxService.AIRTIME,
  TxService.ELECTRICITY,
  TxService.CABLE,
  TxService.EXAM_PIN,
];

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
      const userId = session.userId;
      const data = await cached<DashboardProps>(
        CacheKeys.dashboard(userId),
        async () => {
          const monthStart = new Date();
          monthStart.setDate(1);
          monthStart.setHours(0, 0, 0, 0);

          const [user, recentRows, repeatRows, monthRows, nets, rawPlans, bens, rules] =
            await Promise.all([
              prisma.user.findUnique({
                where: { id: userId },
                include: { wallets: true },
              }),
              prisma.transaction.findMany({
                where: { userId },
                include: { plan: { select: { name: true } } },
                orderBy: { createdAt: "desc" },
                take: 10,
              }),
              prisma.transaction.findMany({
                where: {
                  userId,
                  service: { in: [TxService.DATA, TxService.AIRTIME, TxService.ELECTRICITY] },
                  status: TxStatus.DELIVERED,
                },
                include: { plan: { select: { name: true } } },
                orderBy: { createdAt: "desc" },
                take: 8,
              }),
              prisma.transaction.findMany({
                where: {
                  userId,
                  service: { in: SPEND_SERVICES },
                  status: TxStatus.DELIVERED,
                  createdAt: { gte: monthStart },
                },
                select: { service: true, amount: true, createdAt: true },
              }),
              prisma.network.findMany({
                where: { isActive: true },
                orderBy: { sortOrder: "asc" },
              }),
              prisma.plan.findMany({
                where: { isActive: true, network: { isActive: true } },
                include: { network: { select: { code: true } } },
                orderBy: [{ sortOrder: "asc" }, { retailPrice: "asc" }],
                take: 80,
              }),
              prisma.beneficiary.findMany({
                where: { userId, phone: { not: null } },
                orderBy: { createdAt: "desc" },
                take: 5,
              }),
              readPricingRules(),
            ]);

          // Transfer direction and the other party live in the JSON `meta` column.
          const readMeta = (
            row: (typeof recentRows)[number]
          ): { direction?: string; fromName?: string; toName?: string; faceValue?: number } => {
            try {
              return (row.meta && JSON.parse(row.meta)) || {};
            } catch {
              return {};
            }
          };
          const transferInfo = (row: (typeof recentRows)[number]) => {
            if (row.service !== TxService.WALLET_TRANSFER) return null;
            const meta = readMeta(row);
            const incoming = meta.direction === "IN";
            return { incoming, counterparty: (incoming ? meta.fromName : meta.toName) || null };
          };

          const mapTx = (row: (typeof recentRows)[number]): DashboardTx => ({
            id: row.id,
            orderRef: row.orderRef,
            service: row.service,
            status: row.status,
            amount: Number(row.amount),
            phone: row.phone,
            networkCode: row.networkCode,
            planId: row.planId,
            planName: row.plan?.name ?? null,
            meterNumber: row.meterNumber,
            smartCardNumber: row.smartCardNumber,
            customerName: transferInfo(row)?.counterparty ?? row.customerName,
            incoming: transferInfo(row)?.incoming,
            faceValue: faceValueOf(readMeta(row)),
            createdAt: row.createdAt.toISOString(),
          });

          // Deduplicate repeatable orders by service+phone+planId so pills stay distinct
          const seenRepeat = new Set<string>();
          const repeatTx: DashboardTx[] = [];
          for (const row of repeatRows) {
            const bought = row.planId || faceValueOf(readMeta(row)) || Number(row.amount);
            const key = `${row.service}:${row.phone || row.meterNumber || ""}:${bought}`;
            if (seenRepeat.has(key)) continue;
            seenRepeat.add(key);
            repeatTx.push(mapTx(row));
            if (repeatTx.length >= 4) break;
          }

          // Compute monthly spend breakdown + 7-bucket cumulative sparkline
          let monthlyTotal = 0;
          let dataTotal = 0;
          let powerTotal = 0;
          const buckets = [0, 0, 0, 0, 0, 0, 0];
          const todayDay = Math.max(1, new Date().getDate());

          for (const row of monthRows) {
            const amt = Number(row.amount);
            monthlyTotal += amt;
            if (row.service === TxService.DATA) dataTotal += amt;
            else if (row.service === TxService.ELECTRICITY) powerTotal += amt;
            const dayIdx = Math.min(
              6,
              Math.floor(((row.createdAt.getDate() - 1) / todayDay) * 7)
            );
            buckets[Math.max(0, dayIdx)] += amt;
          }

          // Make sparkline cumulative for a smooth Revolut/Mercury trajectory
          const sparkline: number[] = [];
          let running = 0;
          for (const b of buckets) {
            running += b;
            sparkline.push(running);
          }

          const dataPct = monthlyTotal > 0 ? Math.round((dataTotal / monthlyTotal) * 100) : 0;
          const powerPct = monthlyTotal > 0 ? Math.round((powerTotal / monthlyTotal) * 100) : 0;
          const otherPct = monthlyTotal > 0 ? Math.max(0, 100 - dataPct - powerPct) : 0;

          // Pick up to 3 balanced quick plans per network (preferring SME/budget 500MB-5GB)
          const plansByNet = new Map<NetworkCode, DashboardQuickPlan[]>();
          for (const p of rules.services.DATA ? rawPlans : []) {
            const code = p.network.code as NetworkCode;
            const list = plansByNet.get(code) || [];
            if (list.length >= 3) continue;
            list.push({
              id: p.id,
              networkCode: code,
              name: p.name,
              type: p.type,
              validityDays: p.validityDays,
              price: rolePrice(p.retailPrice, p.resellerPrice, user?.role ?? "USER"),
            });
            plansByNet.set(code, list);
          }
          const quickPlans: DashboardQuickPlan[] = [];
          for (const list of plansByNet.values()) quickPlans.push(...list);

          const networks: DashboardNetwork[] = nets.map((n) => ({
            code: n.code as NetworkCode,
            name: n.name,
            status: n.status,
            uptimePct: Number(n.uptimePct),
          }));

          const beneficiaries: DashboardBeneficiary[] = bens.map((b) => ({
            id: b.id,
            label: b.label,
            phone: b.phone,
            networkCode: b.networkCode,
          }));

          const spend: DashboardSpendSummary = {
            monthlyTotal,
            commissionBalance: Number(
              user?.wallets.find((w) => w.kind === "COMMISSION")?.balance ?? 0
            ),
            dataPct,
            powerPct,
            otherPct,
            sparkline,
          };

          return {
            name: user?.name || user?.phoneLocal || "Member",
            phone: user?.phoneLocal || "",
            balance: Number(
              user?.wallets.find((w) => w.kind === "MAIN")?.balance ?? 0
            ),
            recentTx: recentRows.map(mapTx),
            repeatTx,
            networks,
            services: rules.services,
            quickPlans,
            beneficiaries,
            spend,
          };
        },
        {
          ttl: CacheTTL.operational,
          staleTtl: 300,
          tags: [CacheTags.wallet(userId), CacheTags.catalog],
        }
      );
      props = data;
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
