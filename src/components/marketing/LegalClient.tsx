import Link from "next/link";
import { BackButton } from "@/components/ui/BackButton";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";
import { WRAP } from "@/components/marketing/parts";
import { cn } from "@/lib/cn";

/**
 * Static legal document layout. Only the header rises (CSS); the legal text never animates.
 * Google OAuth verification requires privacy policies as accessible HTML
 * plain/rich text in the page body — not PDFs, iframes, or content that
 * only appears after JS animation.
 * @see https://support.google.com/cloud/answer/13806988
 */
export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  highlight?: boolean;
};

export function LegalClient({
  documentLabel,
  title,
  summary,
  effectiveDate,
  contactEmail,
  sections,
}: {
  documentLabel: string;
  title: string;
  summary: string;
  effectiveDate: string;
  contactEmail: string;
  sections: LegalSection[];
}) {
  const link = "font-semibold text-brand underline underline-offset-2 hover:text-brand-hover";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <MarketingHeader />

      <main id="main" className={cn(WRAP, "py-8 lg:py-14")}>
        {/* Installed app only: browsers have their own back button. */}
        <div className="mb-6 hidden [@media(display-mode:standalone)]:block">
          <BackButton fallbackHref="/" label="Back to previous page" />
        </div>

        <div className="motion-lg rise-group max-w-3xl">
          <p className="eyebrow-pill">{documentLabel}</p>
          <h1 className="mt-5 text-[clamp(2.25rem,4.4vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.03em] text-forest">
            {title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink/72 sm:text-lg">{summary}</p>
          <p className="mt-4 text-[13px] text-ink/60">
            Effective date: <span className="num">{effectiveDate}</span> · Language: English ·
            Jurisdiction: Nigeria
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-12">
          <nav
            className="surface p-4 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto"
            aria-label="Table of contents"
          >
            <p className="eyebrow px-2">Contents</p>
            <ol className="mt-2">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="flex min-h-11 items-center gap-3 rounded-control px-2 py-1.5 text-[13px] leading-snug text-ink/72 hover:bg-well hover:text-forest lg:min-h-9"
                  >
                    <span className="num w-5 shrink-0 text-ink/60">{index + 1}</span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0">
            <article className="surface px-5 sm:px-10">
              {sections.map((section, index) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24 border-b border-line py-8 last:border-b-0"
                >
                  <h2 className="flex gap-3 text-xl font-semibold tracking-[-0.015em] text-forest">
                    <span className="num text-ink/60">{index + 1}.</span>
                    {section.title}
                  </h2>
                  <div
                    className={cn(
                      "mt-4 max-w-[68ch] space-y-3 text-[15px] leading-7 text-ink/80",
                      section.highlight && "rounded-control bg-info-soft p-4 sm:p-5"
                    )}
                  >
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="list-disc space-y-2 pl-5 marker:text-moss">
                        {section.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ))}
            </article>

            <aside className="surface mt-5 p-5 text-sm leading-relaxed text-ink/72 sm:px-10 sm:py-6">
              <p>
                Questions about this document or your personal data:{" "}
                <a href={`mailto:${contactEmail}`} className={cn(link, "break-all")}>
                  {contactEmail}
                </a>
                .
              </p>
              <p className="mt-2">
                Related pages:{" "}
                <Link href="/privacy" className={link}>
                  Privacy Policy
                </Link>
                {" · "}
                <Link href="/terms" className={link}>
                  Terms of Service
                </Link>
                {" · "}
                <Link href="/" className={link}>
                  Home
                </Link>
              </p>
            </aside>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
