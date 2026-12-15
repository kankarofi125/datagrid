"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const NAV_LINKS = [
  { href: "/#services", label: "Services", match: "/#services" },
  { href: "/rates", label: "Rates", match: "/rates" },
  { href: "/about", label: "Trust", match: "/about" },
  { href: "/support", label: "Support", match: "/support" },
] as const;

export function MarketingHeader({
  showMobileSubnav = false,
}: {
  showMobileSubnav?: boolean;
}) {
  const path = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-ink/[0.07] bg-[#f5f4ef]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5"
          aria-label="DataGrid home"
        >
          <span className="font-mono-num grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border border-emerald-300/30 bg-gradient-to-br from-[#1a975f] to-[#0a3c29] text-xs font-bold text-white shadow-[0_6px_16px_-8px_rgba(22,134,83,0.85)]">
            DG
          </span>
          <span className="min-w-0 text-[18px] font-bold leading-none tracking-[-0.03em] text-ink sm:text-[19px]">
            DataGrid
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-ink/[0.08] bg-white/90 p-1 shadow-[0_2px_10px_-6px_rgba(6,28,20,0.16)] md:flex"
        >
          {NAV_LINKS.map((item) => {
            const active =
              item.match !== "/#services" &&
              (path === item.match || path.startsWith(`${item.match}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-semibold transition",
                  active
                    ? "bg-gradient-to-br from-[#104833] to-[#072d20] text-white shadow-sm"
                    : "text-ink/65 hover:bg-[#f5f4ef] hover:text-ink"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link href="/login">
            <Button variant="ghost" size="sm" className="min-h-9 rounded-full px-3.5">
              Log in
            </Button>
          </Link>
          <Link href="/signup">
            <Button size="sm" className="min-h-9 rounded-full bg-gradient-to-br from-[#168653] to-[#0c5837] px-4 shadow-[0_8px_18px_-10px_rgba(22,134,83,0.85)]">
              <span className="sm:hidden">Sign up</span>
              <span className="hidden sm:inline">Create account</span>
            </Button>
          </Link>
        </div>
      </div>

      {showMobileSubnav && (
        <nav
          aria-label="Quick sections"
          className="no-scrollbar flex gap-1.5 overflow-x-auto border-t border-line/70 bg-white/75 px-4 py-2 md:hidden"
        >
          {[
            { href: "/", label: "Home" },
            { href: "/rates", label: "Rates" },
            { href: "/about", label: "Trust" },
            { href: "/support", label: "Support" },
          ].map((item) => {
            const active =
              item.href === "/"
                ? path === "/"
                : path === item.href || path.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                  active
                    ? "bg-green-deep text-paper"
                    : "border border-line bg-paper text-ink/70"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="bg-grid border-t border-white/10 text-paper">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:gap-10 sm:py-14 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-4">
          <div className="flex items-center gap-3">
            <BrandLogo tone="inverse" className="w-12" alt="DataGrid" />
            <div>
              <span className="font-display block text-xl leading-none tracking-tight text-paper">
                DataGrid
              </span>
              <span className="mt-1 block font-mono-num text-[10px] uppercase tracking-[0.16em] text-amber">
                Nigeria VTU Infrastructure
              </span>
            </div>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/68">
            Wallet-first mobile data, airtime, electricity tokens, cable TV, and
            exam pins with automated failover and verifiable receipts.
          </p>
        </div>

        <div className="lg:col-span-2">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/50">
            Product
          </p>
          <ul className="mt-3.5 space-y-2.5 text-sm text-paper/78">
            <li>
              <Link href="/#services" className="transition hover:text-amber">
                Services
              </Link>
            </li>
            <li>
              <Link href="/rates" className="transition hover:text-amber">
                Live rates
              </Link>
            </li>
            <li>
              <Link href="/rates/mtn" className="transition hover:text-amber">
                MTN data plans
              </Link>
            </li>
            <li>
              <Link href="/rates/airtel" className="transition hover:text-amber">
                Airtel data plans
              </Link>
            </li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/50">
            Company &amp; Trust
          </p>
          <ul className="mt-3.5 space-y-2.5 text-sm text-paper/78">
            <li>
              <Link href="/about" className="transition hover:text-amber">
                About &amp; trust
              </Link>
            </li>
            <li>
              <Link href="/support" className="transition hover:text-amber">
                Customer support
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="transition hover:text-amber">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="transition hover:text-amber">
                Terms of Service
              </Link>
            </li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4">
            <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
              Get started
            </p>
            <p className="mt-2 text-sm leading-relaxed text-paper/75">
              Open a verified wallet in under a minute and buy across all four
              networks.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Link
                href="/signup"
                className="pressable flex min-h-10 items-center justify-center rounded-xl bg-[#f9f8f3] px-4 text-xs font-bold text-[#052318]"
              >
                Create free account →
              </Link>
              <Link
                href="/login"
                className="flex min-h-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-xs font-semibold text-white/88 transition hover:bg-white/[0.14]"
              >
                Sign in to wallet
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center font-mono-num text-[11px] text-paper/50 sm:flex-row lg:px-8">
          <p>© {new Date().getFullYear()} DATAGRID · BUILT FOR NIGERIA</p>
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#58d68d]" />
            WAT · ALL SYSTEMS MONITORED
          </p>
        </div>
      </div>
    </footer>
  );
}
