import Link from "next/link";
import { RateTicker } from "@/components/layout/RateTicker";
import { WhatsAppFab } from "@/components/layout/WhatsAppFab";
import { NetworkStatusBoard } from "@/components/landing/NetworkStatusBoard";
import { ProductShowcase } from "@/components/landing/ProductShowcase";
import { RateBoard } from "@/components/landing/RateBoard";
import { MarginCalculator } from "@/components/landing/MarginCalculator";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import {
  DashboardIcon,
  type DashboardIconName,
} from "@/components/dashboard/DashboardIcon";
import { CountUp } from "@/components/motion/CountUp";
import { HeroEnter, Reveal } from "@/components/motion/Reveal";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { Button } from "@/components/ui/Button";
import { GoogleOneTapHost } from "@/components/auth/GoogleOneTapHost";
import { prisma } from "@/lib/db";
import type { NetworkCode } from "@/lib/phone";
import { cached, CacheKeys, CacheTags, CacheTTL } from "@/lib/cache";
import { createPublicMetadata, SITE_DESCRIPTION } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = createPublicMetadata({
  title: "DataGrid Nigeria — Buy Data, Airtime & Pay Bills",
  description: SITE_DESCRIPTION,
  path: "/",
  keywords: [
    "buy data Nigeria",
    "buy airtime Nigeria",
    "pay electricity bill Nigeria",
    "pay DStv online",
    "VTU platform Nigeria",
  ],
});

const LANDING_SERVICES: {
  number: string;
  title: string;
  detail: string;
  blurb: string;
  icon: DashboardIconName;
  badgeClass: string;
  featured?: boolean;
}[] = [
  {
    number: "01",
    title: "Data bundles",
    detail: "SME · CG · Gifting",
    blurb: "MTN, Airtel, Glo & 9mobile delivered in under 15 seconds.",
    icon: "data",
    badgeClass: "bg-white/12 text-amber",
    featured: true,
  },
  {
    number: "02",
    title: "Airtime",
    detail: "All 4 networks",
    blurb: "Instant VTU recharge from ₦50 to ₦100,000.",
    icon: "airtime",
    badgeClass: "bg-[#fcebd1] text-[#9a6316]",
  },
  {
    number: "03",
    title: "Electricity",
    detail: "Instant tokens",
    blurb: "Validate meter name first across major DisCos.",
    icon: "power",
    badgeClass: "bg-[#e4eef7] text-[#2f6fae]",
  },
  {
    number: "04",
    title: "Cable TV",
    detail: "DStv · GOtv · Startimes",
    blurb: "Verify smartcard/IUC and renew bouquets cleanly.",
    icon: "cable",
    badgeClass: "bg-[#efe9fa] text-[#6e4fb0]",
  },
  {
    number: "05",
    title: "Exam pins",
    detail: "WAEC · NECO · NABTEB",
    blurb: "Copyable result-checker pins issued immediately.",
    icon: "exam",
    badgeClass: "bg-[#e1f3ef] text-[#1e8a76]",
  },
];

async function getLandingData() {
  try {
    return await cached(
      CacheKeys.landing(),
      async () => {
        const [networks, plans, tickerSetting] = await Promise.all([
          prisma.network.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          }),
          prisma.plan.findMany({
            where: { isActive: true },
            include: { network: true },
            orderBy: { sortOrder: "asc" },
            take: 24,
          }),
          prisma.setting.findUnique({ where: { key: "ticker.items" } }),
        ]);
        return {
          networks: networks.map((n) => ({
            code: n.code as NetworkCode,
            name: n.name,
            status: n.status,
            uptimePct: Number(n.uptimePct),
          })),
          plans: plans.map((p) => ({
            id: p.id,
            name: p.name,
            type: p.type,
            sizeMb: p.sizeMb,
            validityDays: p.validityDays,
            retailPrice: Number(p.retailPrice),
            networkCode: p.network.code as NetworkCode,
          })),
          ticker: tickerSetting
            ? (JSON.parse(tickerSetting.value) as string[])
            : undefined,
        };
      },
      { ttl: CacheTTL.catalog, staleTtl: 3600, tags: [CacheTags.catalog] }
    );
  } catch {
    return { networks: undefined, plans: undefined, ticker: undefined };
  }
}

export default async function LandingPage() {
  const data = await getLandingData();

  return (
    <>
      <ScrollProgress />
      <RateTicker items={data.ticker} />
      {/* Google One Tap — soft continue card for signed-in Google browsers */}
      <GoogleOneTapHost context="signin" />

      <MarketingHeader />

      <main id="main">
        {/* ── Hero ── */}
        <section className="relative overflow-hidden border-b border-line bg-[radial-gradient(circle_at_88%_0%,rgba(242,166,61,.2),transparent_30%),radial-gradient(circle_at_0%_75%,rgba(22,134,83,.11),transparent_36%),linear-gradient(180deg,#f9f7f2_0%,#efebe1_100%)]">
          <div
            className="pointer-events-none absolute -right-24 top-10 h-96 w-96 rounded-full bg-amber/12 blur-3xl"
            aria-hidden
          />
          <div className="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:pb-12 sm:pt-12 lg:px-8 lg:pb-14 lg:pt-12">
            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="min-w-0 lg:col-span-6 xl:col-span-7">
                <HeroEnter delay={0}>
                  <span className="inline-flex items-center gap-2 rounded-full border border-green/20 bg-white/85 px-3 py-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green shadow-sm">
                    <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-green" />
                    DataGrid · Nigeria · 99.6% Uptime
                  </span>
                  <h1 className="font-display mt-4 text-[clamp(2.65rem,7.8vw,4.75rem)] leading-[0.91] tracking-tight text-ink">
                    Data in ten
                    <br />
                    seconds.{" "}
                    <span className="text-green">Light in twenty.</span>
                  </h1>
                </HeroEnter>

                <HeroEnter delay={60}>
                  <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink/68 sm:text-[17px]">
                    The premium way to buy data, airtime, electricity tokens,
                    cable TV and exam pins — wallet checkout, clear order
                    status, and automatic refunds when a provider fails.
                  </p>
                </HeroEnter>

                <HeroEnter delay={110}>
                  <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                    <Link href="/signup" className="w-full sm:w-auto">
                      <Button size="lg" className="w-full px-7 sm:w-auto">
                        Open a free wallet →
                      </Button>
                    </Link>
                    <Link href="/rates" className="w-full sm:w-auto">
                      <Button
                        size="lg"
                        variant="ghost"
                        className="w-full sm:w-auto"
                      >
                        Compare live rates
                      </Button>
                    </Link>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono-num text-[10px] uppercase tracking-wide text-ink/55">
                    <span>Wallet checkout</span>
                    <span className="text-ink/25">·</span>
                    <span>Receipt on every order</span>
                    <span className="text-ink/25">·</span>
                    <span>Auto-refund guarantee</span>
                  </div>
                </HeroEnter>

                <HeroEnter delay={150}>
                  <div className="mt-7 grid max-w-lg grid-cols-3 gap-2.5 sm:gap-3">
                    {[
                      { label: "Delivered", value: 412, prefix: "₦", suffix: "M" },
                      { label: "Orders", value: 96000, suffix: "+" },
                      { label: "Uptime", static: "99.6%", accent: true },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className={
                          stat.accent
                            ? "wallet-card rounded-2xl border border-white/10 p-3.5 text-paper sm:p-4"
                            : "rounded-2xl border border-line bg-white/88 p-3.5 shadow-[0_12px_28px_-22px_rgba(14,33,26,.4)] backdrop-blur sm:p-4"
                        }
                      >
                        <p
                          className={
                            stat.accent
                              ? "font-mono-num text-[10px] font-semibold tracking-widest text-amber"
                              : "font-mono-num text-[10px] font-semibold tracking-widest text-ink/55"
                          }
                        >
                          {stat.label.toUpperCase()}
                        </p>
                        <p
                          className={
                            stat.accent
                              ? "font-mono-num mt-1.5 text-lg font-bold sm:text-2xl"
                              : "font-mono-num mt-1.5 text-lg font-bold text-ink sm:text-2xl"
                          }
                        >
                          {stat.static ?? (
                            <CountUp
                              value={stat.value!}
                              prefix={stat.prefix}
                              suffix={stat.suffix}
                            />
                          )}
                        </p>
                      </div>
                    ))}
                  </div>
                </HeroEnter>
              </div>

              <div id="buy" className="min-w-0 scroll-mt-24 lg:col-span-6 xl:col-span-5">
                <HeroEnter delay={90}>
                  <ProductShowcase />
                </HeroEnter>
              </div>
            </div>

            {/* Full-width Live Network Telemetry Band */}
            <div className="mt-8 lg:mt-10">
              <NetworkStatusBoard variant="strip" networks={data.networks} />
            </div>
          </div>
        </section>

        {/* ── Services ── */}
        <section
          id="services"
          className="scroll-mt-20 bg-paper py-14 sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.18em] text-green">
                    One reliable checkout
                  </p>
                  <h2 className="font-display mt-2 text-[clamp(2rem,5vw,3.35rem)] leading-[0.94] text-ink">
                    FIVE THINGS.
                    <br />
                    ONE GRID.
                  </h2>
                </div>
                <p className="max-w-md text-sm leading-relaxed text-ink/62 sm:text-right">
                  Everyday digital payments in one clean account — single wallet,
                  verifiable receipt trail, and multi-provider failover you never
                  have to think about.
                </p>
              </div>
            </Reveal>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
              {LANDING_SERVICES.map((service, index) => (
                <Reveal
                  key={service.title}
                  delay={index * 45}
                  className={service.featured ? "col-span-2 sm:col-span-1" : undefined}
                >
                  <Link
                    href="/signup"
                    className={
                      service.featured
                        ? "wallet-card group relative flex h-full flex-col overflow-hidden rounded-[22px] border border-green-deep p-5 text-paper transition duration-300 hover:-translate-y-1"
                        : "group relative flex h-full flex-col overflow-hidden rounded-[22px] border border-line bg-white p-4 shadow-[0_16px_40px_-30px_rgba(14,33,26,.42)] transition duration-300 hover:-translate-y-1 hover:border-green/35 hover:shadow-[0_28px_50px_-28px_rgba(14,33,26,.38)] sm:p-5"
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${service.badgeClass}`}
                      >
                        <DashboardIcon name={service.icon} className="h-5 w-5" />
                      </span>
                      <span
                        className={
                          service.featured
                            ? "rounded-md bg-amber px-2 py-0.5 font-mono-num text-[9px] font-bold uppercase tracking-wider text-[#241602]"
                            : "font-mono-num text-[10px] font-semibold text-ink/45"
                        }
                      >
                        {service.featured ? "MOST POPULAR" : service.number}
                      </span>
                    </div>

                    <h3
                      className={
                        service.featured
                          ? "mt-5 text-lg font-bold text-paper"
                          : "mt-5 text-lg font-bold text-ink"
                      }
                    >
                      {service.title}
                    </h3>
                    <p
                      className={
                        service.featured
                          ? "mt-1 font-mono-num text-[10px] uppercase tracking-wider text-amber"
                          : "mt-1 font-mono-num text-[10px] uppercase tracking-wider text-green"
                      }
                    >
                      {service.detail}
                    </p>
                    <p
                      className={
                        service.featured
                          ? "mt-2 text-xs leading-relaxed text-paper/75"
                          : "mt-2 text-xs leading-relaxed text-ink/60"
                      }
                    >
                      {service.blurb}
                    </p>

                    <span
                      className={
                        service.featured
                          ? "mt-auto pt-4 text-xs font-semibold text-amber transition group-hover:translate-x-0.5"
                          : "mt-auto pt-4 text-xs font-semibold text-green transition group-hover:translate-x-0.5"
                      }
                    >
                      Get started →
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ── Rate desk ── */}
        <section
          id="rates"
          className="scroll-mt-20 border-y border-line bg-[#efebe1] py-14 sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.2em] text-green">
                    Rate desk
                  </p>
                  <h2 className="font-display mt-2 text-[clamp(2rem,5vw,3.35rem)] leading-[0.94] text-ink">
                    PRICES ON THE GRID.
                  </h2>
                  <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-ink/62">
                    Live catalogue samples — open an account for full plans,
                    agent wholesale margins, and instant wallet checkout.
                  </p>
                </div>
                <Link
                  href="/rates"
                  className="inline-flex min-h-10 items-center text-sm font-semibold text-green hover:underline"
                >
                  Open full rate directory →
                </Link>
              </div>
            </Reveal>
            <div className="mt-8 grid items-stretch gap-5 sm:mt-10 sm:gap-6 lg:grid-cols-5 lg:gap-8">
              <Reveal className="min-w-0 lg:col-span-3" delay={40}>
                <RateBoard />
              </Reveal>
              <Reveal className="min-w-0 lg:col-span-2" delay={100}>
                <MarginCalculator />
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── Moats ── */}
        <section
          id="why"
          className="scroll-mt-20 relative overflow-hidden bg-[radial-gradient(circle_at_90%_10%,rgba(242,166,61,.16),transparent_32%),linear-gradient(155deg,#123b2a,#0a2e22)] py-14 text-paper sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <Reveal>
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.2em] text-amber">
                Why DataGrid
              </p>
              <h2 className="font-display mt-2.5 text-[clamp(2rem,5.5vw,3.5rem)] leading-[0.94]">
                Built for Nigeria.
                <br />
                Not a template.
              </h2>
            </Reveal>
            <ul className="moat-grid mt-8 sm:mt-12">
              {[
                ["Wallet checkout", "Fund once via Monnify and buy data, airtime, and bills in seconds."],
                [
                  "Network auto-detect",
                  "0803… snaps straight to MTN using our live Nigerian prefix map.",
                ],
                ["Live status board", "Real-time carrier uptime monitoring before you spend a kobo."],
                [
                  "Provider failover",
                  "Multiple VTU adapters behind one router with instant auto-refund on failure.",
                ],
                ["Scheduled top-ups", "Automate recurring bundles — e.g. 1GB every Friday at 6pm WAT."],
                ["One-tap repeat", "Recent delivered orders sit as quick-repeat cards on your home screen."],
              ].map(([t, d], i) => (
                <Reveal key={t} delay={i * 40} as="li">
                  <div className="h-full rounded-[22px] border border-white/10 bg-white/[0.06] p-5 shadow-[0_16px_40px_-30px_rgba(0,0,0,.7)] transition duration-300 hover:-translate-y-1 hover:border-amber/30 hover:bg-white/[0.09] sm:p-6">
                    <p className="font-mono-num text-[11px] font-semibold text-amber">
                      {String(i + 1).padStart(2, "0")}
                    </p>
                    <h3 className="mt-2.5 text-base font-bold sm:text-lg">
                      {t}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-paper/72 sm:mt-2">
                      {d}
                    </p>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Trust / OAuth compact ── */}
        <section className="border-b border-line bg-paper py-12 sm:py-16">
          <div className="mx-auto max-w-5xl px-4 lg:px-8">
            <Reveal>
              <div className="grid items-center gap-6 rounded-[26px] border border-line bg-white p-6 shadow-[0_22px_54px_-34px_rgba(14,33,26,.35)] sm:p-8 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-green">
                    Trust &amp; access control
                  </p>
                  <h2 className="font-display mt-2 text-2xl text-ink sm:text-3xl">
                    Secure by design.
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink/65 sm:text-[15px]">
                    Optional{" "}
                    <strong className="font-semibold text-ink">Google sign-in</strong>{" "}
                    uses only OpenID Connect scopes{" "}
                    <code className="rounded bg-paper px-1.5 py-0.5 font-mono-num text-[11px] text-ink">
                      openid
                    </code>
                    ,{" "}
                    <code className="rounded bg-paper px-1.5 py-0.5 font-mono-num text-[11px] text-ink">
                      email
                    </code>
                    , and{" "}
                    <code className="rounded bg-paper px-1.5 py-0.5 font-mono-num text-[11px] text-ink">
                      profile
                    </code>{" "}
                    — then links to a verified Nigerian phone. We never access
                    Gmail, Drive, or contacts.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
                    <Link href="/privacy" className="text-green hover:underline">
                      Privacy Policy →
                    </Link>
                    <Link href="/terms" className="text-green hover:underline">
                      Terms of Service →
                    </Link>
                    <Link href="/about" className="text-green hover:underline">
                      About &amp; trust →
                    </Link>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 lg:col-span-4">
                  {[
                    ["PIN", "Scrypt hashed"],
                    ["2FA", "Optional email"],
                    ["NDPA", "2023 aligned"],
                    ["AUDIT", "Every order"],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-2xl border border-line bg-paper/75 p-3.5"
                    >
                      <p className="font-mono-num text-[10px] font-bold tracking-wider text-green">
                        {k}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-ink">{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── FAQ ── */}
        <section
          id="faq"
          className="scroll-mt-20 mx-auto max-w-5xl px-4 py-14 sm:py-16 lg:px-8 lg:py-20"
        >
          <Reveal>
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.18em] text-green">
              Answers
            </p>
            <h2 className="font-display mt-2 text-[clamp(2rem,5vw,3.15rem)] text-ink">
              FREQUENT QUESTIONS.
            </h2>
          </Reveal>
          <dl className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-4">
            {[
              [
                "Do I need an account?",
                "Yes for wallet purchases. Sign up with name, email and phone (OTP on both), set a PIN, fund your wallet, then buy in seconds.",
              ],
              [
                "How fast is delivery?",
                "Most data and airtime land in under 15 seconds via our multi-provider router with automatic failover and instant auto-refunds.",
              ],
              [
                "Can I become a reseller?",
                "Yes. Hit the lifetime volume threshold and agent tier unlocks wholesale rates plus Bearer API keys automatically.",
              ],
              [
                "What happens when I sign in with Google?",
                "We use only your verified email, name, profile image and stable Google ID to authenticate and link your DataGrid account. We never access Gmail, Drive, or contacts.",
              ],
            ].map(([q, a], i) => (
              <Reveal key={q} delay={i * 45}>
                <div className="h-full rounded-[20px] border border-line bg-white p-5 shadow-[0_12px_32px_-28px_rgba(14,33,26,.42)] sm:p-6">
                  <dt className="text-base font-bold text-ink">{q}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-ink/65">
                    {a}
                  </dd>
                </div>
              </Reveal>
            ))}
          </dl>
        </section>
      </main>

      <MarketingFooter />
      <WhatsAppFab hideOnMobile />
    </>
  );
}
