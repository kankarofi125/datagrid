"use client";

import { BackButton } from "@/components/ui/BackButton";
import { ButtonLink } from "@/components/ui/Button";
import { PageShell } from "@/components/motion/PageChrome";
import { Glyph } from "@/components/ui/Glyph";
import { isAgentApiEnabled } from "@/lib/features";
import { AgentConsoleView, Benefits } from "./AgentConsole";

export default function AgentPage() {
  if (!isAgentApiEnabled()) {
    return <AgentComingSoonView />;
  }
  return <AgentConsoleView />;
}

function AgentComingSoonView() {
  return (
    <PageShell>
      <h1 className="sr-only">Agent and API</h1>
      <div className="bento lg:grid-cols-12">
        <section className="forest-card grid-mark rise flex flex-col items-start p-5 lg:col-span-8 lg:min-h-[420px] lg:p-8">
          <Glyph name="agent" size={44} cut="var(--forest)" />
          <p className="mt-8 rounded-lg bg-well px-2.5 py-1 text-xs font-bold text-warning lg:mt-auto">
            Coming soon
          </p>
          <h2 className="display mt-3 max-w-lg text-[clamp(2rem,9vw,3.25rem)] text-ink">
            Agent and developer API
          </h2>
          <p className="mt-3 max-w-md text-[15px] leading-snug text-ink/72">
            Wholesale reseller pricing and API keys are not active yet. We’re preparing them for an
            upcoming release.
          </p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
            <ButtonLink href="/services" variant="inverse" size="lg">
              Explore services
            </ButtonLink>
            <BackButton
              fallbackHref="/dashboard"
              label="Go back"
              className="h-13! justify-center rounded-control! border-transparent! bg-white/12! text-white! hover:bg-white/20!"
            />
          </div>
        </section>
        <Benefits className="lg:col-span-4" />
      </div>
    </PageShell>
  );
}
