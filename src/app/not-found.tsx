import { BrandLogo } from "@/components/brand/BrandLogo";
import { ButtonLink } from "@/components/ui/Button";
import { siteHref } from "@/lib/domains";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="surface w-full max-w-md p-6 text-center sm:p-8">
        <BrandLogo alt="DataGrid" className="mx-auto w-12" />
        <p className="num mt-5 text-sm font-semibold text-steel">404</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.015em] text-ink">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/72">
          The link may be old or mistyped. Check the address, or start again from the home page.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <ButtonLink href="/">Go to home page</ButtonLink>
          <ButtonLink href={siteHref("/dashboard")} variant="ghost">
            Open dashboard
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
