import { BrandLogo } from "@/components/brand/BrandLogo";
import { ButtonLink } from "@/components/ui/Button";
import { siteHref } from "@/lib/domains";

/** The mark with one square missing. */
export default function NotFound() {
  return (
    <main id="main" className="flex min-h-dvh flex-col bg-canvas p-2 lg:p-gutter">
      <div className="forest-card flex flex-1 flex-col justify-between gap-12 rounded-[26px] p-6 lg:rounded-[34px] lg:p-12">
        <BrandLogo variant="lockup" className="lg:text-2xl" />
        <div aria-hidden className="grid w-[min(46vw,15rem)] grid-cols-2 gap-[8%]">
          <span className="aspect-square rounded-[22%] bg-white" />
          <span className="aspect-square rounded-[22%] bg-white" />
          <span className="aspect-square rounded-[22%] bg-white" />
          <span className="aspect-square rounded-[22%] border-2 border-dashed border-brand" />
        </div>
        <div>
          <h1 className="display max-w-[11em] text-[clamp(2.5rem,7vw,5.5rem)]">This page is not here</h1>
          <p className="mt-4 max-w-md text-lg leading-normal text-ink/72">
            The link may be old or mistyped. Your wallet and orders are fine.
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            <ButtonLink href={siteHref("/dashboard")} size="lg">
              Open DataGrid
            </ButtonLink>
            <ButtonLink href="/" variant="inverse-ghost" size="lg">
              Home page
            </ButtonLink>
          </div>
        </div>
      </div>
    </main>
  );
}
