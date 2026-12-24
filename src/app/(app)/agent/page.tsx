"use client";

import { BackButton } from "@/components/ui/BackButton";
import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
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
    <div className="mx-auto grid max-w-5xl items-start gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-5 lg:px-7 lg:py-6">
      <h1 className="sr-only">Agent and API</h1>
      <section className="forest-card rise p-6 lg:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-warning-bright">
          <Icon name="clock" size={14} />
          Coming soon
        </span>
        <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-white">
          Agent and developer API
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-moss-light">
          Wholesale reseller pricing and API keys are not active yet. We’re preparing them for an
          upcoming release.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <ButtonLink href="/services" variant="inverse">
            Explore services
          </ButtonLink>
          <BackButton
            fallbackHref="/dashboard"
            label="Go back"
            className="justify-center border-white/20! bg-white/8! text-white! hover:bg-white/16! lg:h-11"
          />
        </div>
      </section>
      <Benefits />
    </div>
  );
}
