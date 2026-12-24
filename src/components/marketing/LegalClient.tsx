import Link from "next/link";
import { MarketingPage } from "@/components/marketing/MarketingChrome";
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
    <MarketingPage>
      <div className="px-3 pb-8 pt-10 lg:px-5 lg:pb-10 lg:pt-20">
        <h1 className="display text-[clamp(2.5rem,6vw,5rem)]">{title}</h1>
        <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-ink/72">{summary}</p>
        <p className="mt-4 text-[13px] text-ink/72">
          Effective date: <span className="num">{effectiveDate}</span> · Language: English · Jurisdiction: Nigeria
        </p>
      </div>

      <div className="grid gap-gutter lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <nav
          className="moss-panel p-3 lg:sticky lg:top-[5.75rem] lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto"
          aria-label={`Contents of ${documentLabel}`}
        >
          <ol>
            {sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="flex min-h-11 items-center gap-3 rounded-control px-3 py-1.5 text-sm font-semibold leading-snug text-ink/80 hover:bg-card hover:text-ink lg:min-h-9"
                >
                  <span className="num w-5 shrink-0 text-ink/72">{index + 1}</span>
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-gutter">
          <article className="surface px-5 lg:px-10">
            {sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-24 border-b border-line py-9 last:border-b-0"
              >
                <h2 className="display flex gap-3 text-xl lg:text-2xl">
                  <span className="num text-ink/65">{index + 1}</span>
                  {section.title}
                </h2>
                <div
                  className={cn(
                    "mt-4 max-w-[68ch] space-y-3 text-base leading-7 text-ink/80",
                    section.highlight && "rounded-[18px] bg-well p-4 lg:p-6"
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

          <aside className="surface p-5 text-[15px] leading-relaxed text-ink/72 lg:px-10 lg:py-7">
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
    </MarketingPage>
  );
}
