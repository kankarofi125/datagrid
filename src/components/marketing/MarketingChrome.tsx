"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { BackButton } from "@/components/ui/BackButton";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { WRAP } from "@/components/marketing/parts";
import { ThemeButton, ThemePicker } from "@/components/theme/ThemeControls";
import { cn } from "@/lib/cn";
import { ROOT_DOMAIN } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { siteHref } from "@/lib/domains";

const NAV_LINKS = [
    { href: "/#services", label: "Services" },
  { href: "/rates", label: "Prices" },
  { href: "/about", label: "About" },
  { href: "/support", label: "Support" },
] as const;

function isActive(path: string, href: string) {
  if (href.includes("#")) return false;
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

export function MarketingHeader() {
  const path = usePathname();
  // Holds the path the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  // A marker at the very top of the page leaves the screen once it is scrolled.
  const top = useRef<HTMLSpanElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!top.current) return;
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    observer.observe(top.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <span ref={top} aria-hidden className="pointer-events-none absolute left-0 top-0 h-2 w-px" />
      <header className="sticky top-0 z-40 mx-auto w-full max-w-[1640px] px-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] lg:px-gutter lg:pt-gutter">
        <div
          className={cn(
            "flex h-16 items-center justify-between gap-3 rounded-[22px] bg-card pl-4 pr-2 transition-shadow duration-200 lg:pl-5",
            (scrolled || open) && "shadow-card"
          )}
        >
          <Link href="/" aria-label={`${SITE_NAME} home`} className="flex min-h-11 items-center">
            <BrandLogo variant="lockup" />
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((item) => {
              const active = isActive(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center rounded-control px-4 text-[15px] font-semibold transition-colors",
                    active ? "bg-well text-ink" : "text-ink/72 hover:bg-well hover:text-ink"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1">
            <ThemeButton className="h-11 w-11 text-ink hover:bg-well max-sm:hidden" />
            <Link
              href={siteHref("/login")}
              className="hidden h-11 items-center whitespace-nowrap rounded-control px-4 text-[15px] font-semibold text-ink hover:bg-well sm:flex"
            >
              Log in
            </Link>
            {/* Forest: the lit one on the page is the page's own. */}
            <ButtonLink href={siteHref("/signup")} variant="secondary" className="h-12! max-sm:px-3.5">
              Sign up
            </ButtonLink>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-control text-ink hover:bg-well lg:hidden"
              aria-expanded={open}
              aria-controls="marketing-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpenOn(open ? null : path)}
            >
              <Icon name={open ? "x" : "menu"} size={22} />
            </button>
          </div>
        </div>

        <div
          id="marketing-menu"
          inert={!open}
          className={cn(
            "on-forest absolute inset-x-2 top-[calc(100%+0.5rem)] rounded-[26px] bg-forest p-3 shadow-lift lg:hidden",
            "motion-safe:transition-[opacity,translate,visibility] motion-safe:duration-200 [html.low-data_&]:transition-none",
            open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          )}
        >
          <nav aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => {
              const active = isActive(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpenOn(null)}
                  className={cn(
                    "display flex min-h-15 items-center justify-between rounded-[16px] px-4 text-[1.75rem]",
                    active ? "bg-white/12" : "active:bg-white/8"
                  )}
                >
                  {item.label}
                  {active && <span aria-hidden className="h-3 w-3 rounded-[4px] bg-brand" />}
                </Link>
              );
            })}
            <ThemePicker className="mt-4 flex sm:hidden" />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <ButtonLink href={siteHref("/login")} variant="inverse-ghost" size="lg">
                Log in
              </ButtonLink>
              <ButtonLink href={siteHref("/signup")} size="lg">
                Sign up
              </ButtonLink>
            </div>
          </nav>
        </div>
      </header>
    </>
  );
}

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#services", label: "Services" },
      { href: "/rates", label: "All data prices" },
      { href: "/#faq", label: "Questions" },
    ],
  },
  {
    title: "Data plans",
    links: [
      { href: "/rates/mtn", label: "MTN" },
      { href: "/rates/airtel", label: "Airtel" },
      { href: "/rates/glo", label: "Glo" },
      { href: "/rates/9mobile", label: "9mobile" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/support", label: "Support" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: siteHref("/login"), label: "Log in" },
      { href: siteHref("/signup"), label: "Create account" },
    ],
  },
] as const;

/** The company registration number an admin saved, or nothing until there is one. */
function useRcNumber(): string | null {
  const [rcNumber, setRcNumber] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/company")
      .then((res) => (res.ok ? res.json() : null))
      .then((company) => setRcNumber(company?.rcNumber ?? null))
      .catch(() => {});
  }, []);
  return rcNumber;
}

export function MarketingFooter() {
  const rcNumber = useRcNumber();
  const contactEmail =
    process.env.NEXT_PUBLIC_LEGAL_EMAIL || `privacy@${ROOT_DOMAIN}`;

  return (
    <footer className={cn(WRAP, "pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] pt-gutter lg:pb-gutter")}>
      <div className="forest-card overflow-hidden rounded-[26px] px-5 pt-8 lg:rounded-[34px] lg:px-10 lg:pt-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-4">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-[13px] font-semibold text-ink/65">{column.title}</p>
              <ul className="mt-1.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="flex min-h-11 items-center text-[15px] font-semibold hover:text-brand sm:min-h-9"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-1 text-[13px] text-ink/72 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p>
            © {new Date().getFullYear()} {SITE_NAME}
            {rcNumber && <span className="num"> · {rcNumber}</span>}
          </p>
          <a
            href={`mailto:${contactEmail}`}
            className="inline-flex min-h-11 items-center gap-2 break-all font-semibold text-ink hover:text-brand"
          >
            <Icon name="mail" size={16} />
            {contactEmail}
          </a>
        </div>

        {/* The name, as wide as the tile and standing on its edge. */}
        <svg viewBox="0 0 1000 152" aria-hidden className="mt-6 block w-full text-white/10">
          <text
            x="-6"
            y="150"
            textLength="1010"
            lengthAdjust="spacingAndGlyphs"
            fill="currentColor"
            fontSize="206"
            fontWeight="700"
            style={{ fontStretch: "120%" }}
          >
            {SITE_NAME}
          </text>
        </svg>
      </div>
    </footer>
  );
}

/** Header, content and footer of a public page other than the landing page. */
export function MarketingPage({
  backTo = "/",
  backLabel = "Back to previous page",
  children,
}: {
  backTo?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <MarketingHeader />
      <main id="main" className={cn(WRAP, "flex-1 pt-2 lg:pt-gutter")}>
        {/* Installed app only: browsers have their own back button. */}
        <div className="mb-2 hidden [@media(display-mode:standalone)]:block">
          <BackButton fallbackHref={backTo} label={backLabel} />
        </div>
        {children}
      </main>
      <MarketingFooter />
    </div>
  );
}
