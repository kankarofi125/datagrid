/**
 * Feature flag controlling the Agent & Developer API console and public v1 endpoints.
 * Keep disabled until reseller/API onboarding is ready for launch.
 * Set `NEXT_PUBLIC_AGENT_API_ENABLED=true` to re-enable without code changes.
 */
export function isAgentApiEnabled(): boolean {
  const raw = (process.env.NEXT_PUBLIC_AGENT_API_ENABLED || "")
    .trim()
    .toLowerCase();
  return raw === "true" || raw === "1" || raw === "on";
}

export const AGENT_API_DISABLED_MESSAGE =
  "Agent & Developer API access is coming soon and is currently disabled.";
