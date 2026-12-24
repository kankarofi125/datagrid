"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { WRAP } from "@/components/marketing/parts";
import { ThemeButton, ThemePicker } from "@/components/theme/ThemeControls";
import { cn } from "@/lib/cn";
import { ROOT_DOMAIN } from "@/lib/domains";
import { SITE_NAME } from "@/lib/site";
import { siteHref } from "@/lib/domains";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/#services", label: "Services" },
  { href: "/rates", label: "Rates" },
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
      <header
        className={cn(
          "sticky top-0 z-40 border-b border-line bg-card transition-shadow duration-200",
          scrolled && "shadow-card"
        )}
      >
        <div className={cn(WRAP, "flex h-16 items-center justify-between gap-4 lg:h-20")}>
          <Link href="/" aria-label={`${SITE_NAME} home`} className="flex min-h-11 items-center">
            <BrandLogo variant="lockup" />
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center lg:flex">
            {NAV_LINKS.map((item) => {
              const active = isActive(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-11 items-center rounded-control px-3 text-sm font-medium transition xl:px-4",
                    active ? "text-brand" : "text-ink/72 hover:text-forest"
                  )}
                >
                  {item.label}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-brand xl:inset-x-4",
                      // Each page has its own header, so the active line draws in afresh.
                      active
                        ? "grow-x"
                        : "origin-left scale-x-0 motion-safe:transition-[scale] motion-safe:duration-200 group-hover:scale-x-100"
                    )}
                  />
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeButton className="h-11 w-11 text-forest hover:bg-well max-sm:hidden" />
            <Link
              href={siteHref("/login")}
              className="hidden h-11 items-center whitespace-nowrap rounded-control px-3 text-sm font-semibold text-forest hover:text-brand sm:flex"
            >
              Log in
            </Link>
            <ButtonLink href={siteHref("/signup")} className="max-sm:px-3 max-sm:text-[13px]">
              <span className="sm:hidden">Sign up</span>
              <span className="hidden sm:inline">Create account</span>
            </ButtonLink>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-control text-forest hover:bg-well lg:hidden"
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
            "absolute inset-x-0 top-full border-b border-line bg-card shadow-lift lg:hidden",
            "motion-safe:transition-[opacity,translate,visibility] motion-safe:duration-200 [html.low-data_&]:transition-none",
            open ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          )}
        >
          <nav aria-label="Mobile navigation" className={cn(WRAP, "py-3")}>
            {NAV_LINKS.map((item) => {
              const active = isActive(path, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpenOn(null)}
                  className={cn(
                    "flex min-h-12 items-center justify-between rounded-control px-3 text-base font-medium",
                    active ? "bg-brand-soft text-brand-hover" : "text-ink hover:bg-well"
                  )}
                >
                  {item.label}
                  <Icon name="chevron-right" size={18} className="text-ink/40" />
                </Link>
              );
            })}
            <ThemePicker className="mt-3 flex sm:hidden" />
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-4">
              <ButtonLink href={siteHref("/login")} variant="ghost" size="lg">
                Log in
              </ButtonLink>
              <ButtonLink href={siteHref("/signup")} size="lg">
                Create account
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
    <footer className="border-t border-line bg-card">
      <div className={cn(WRAP, "grid gap-10 py-12 lg:grid-cols-12 lg:py-16")}>
        <div className="lg:col-span-4">
          <BrandLogo variant="lockup" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink/72">
            Data, airtime, electricity, cable TV, exam pins and identity slips,
            paid from one wallet.
          </p>
          <p className="mt-5 text-xs text-ink/60">Privacy and data requests</p>
          <a
            href={`mailto:${contactEmail}`}
            className="inline-flex min-h-11 items-center gap-2 break-all text-sm font-semibold text-forest hover:text-brand"
          >
            <Icon name="mail" size={18} />
            {contactEmail}
          </a>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="eyebrow">{column.title}</p>
              <ul className="mt-2">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="flex min-h-11 items-center text-sm text-ink/72 hover:text-brand sm:min-h-9"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-line">
        <div
          className={cn(
            WRAP,
            "flex flex-col gap-1 py-5 text-xs text-ink/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          )}
        >
          <p>
            © {new Date().getFullYear()} {SITE_NAME} · {ROOT_DOMAIN}
            {rcNumber && <span className="num"> · {rcNumber}</span>}
          </p>
          <p>
            Crafted and Designed by{" "}
            <a
              href="https://www.innovatech-ng.com"
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-11 items-center font-semibold text-forest hover:text-brand sm:min-h-0"
            >
              InnovaTech
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
