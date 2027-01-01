export type BlueprintComponentEvidence = {
  tool_id: string;
  integration_id: string;
};

export type CatalogToolEvidence = {
  id: string;
  status: string;
  verification: string;
};

export type IntegrationEvidence = {
  id: string;
  tool_id: string;
  status: string;
  test_evidence_url: string | null;
  last_tested_at: string | null;
};

const EVIDENCE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function isFreshEvidence(
  value: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!value) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) &&
    timestamp <= nowMs &&
    nowMs - timestamp <= EVIDENCE_MAX_AGE_MS;
}

export function hasCurrentBlueprintDependencies(
  components: readonly BlueprintComponentEvidence[],
  tools: readonly CatalogToolEvidence[],
  integrations: readonly IntegrationEvidence[],
  nowMs = Date.now()
): boolean {
  if (components.length === 0) return false;

  const toolById = new Map(tools.map((tool) => [tool.id, tool]));
  const integrationById = new Map(integrations.map((integration) => [integration.id, integration]));

  return components.every((component) => {
    const tool = toolById.get(component.tool_id);
    const integration = integrationById.get(component.integration_id);

    return Boolean(
      tool &&
      tool.status === "published" &&
      tool.verification === "verified" &&
      integration &&
      integration.tool_id === component.tool_id &&
      integration.status === "verified" &&
      integration.test_evidence_url &&
      isFreshEvidence(integration.last_tested_at, nowMs)
    );
  });
}

export function hasAdminRole(appMetadata: unknown): boolean {
  return Boolean(
    appMetadata &&
    typeof appMetadata === "object" &&
    !Array.isArray(appMetadata) &&
    (appMetadata as Record<string, unknown>).role === "admin"
  );
}
