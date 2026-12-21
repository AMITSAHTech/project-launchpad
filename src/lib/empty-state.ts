import type { RunState, RunnerConfig } from "@/lib/types";

export const DEFAULT_RUNNER_CONFIG: RunnerConfig = {
  runnerEndpoint: "http://127.0.0.1:8787/run-state",
  pollIntervalMs: 3000,
  githubRepo: "",
  sonarProjectKey: "",
  sonarOrg: "",
  verificationPath: "cli_mcp",
  budgetCapUsd: 20,
  maxRetries: 3,
};

/**
 * Returns an honest empty state containing zero fabricated runs, PRs, logs, or metrics.
 */
export function createEmptyRunState(config: RunnerConfig = DEFAULT_RUNNER_CONFIG): RunState {
  return {
    runId: "awaiting-runner",
    ...(config.githubRepo ? { githubRepo: config.githubRepo } : {}),
    ...(config.sonarProjectKey ? { sonarProjectKey: config.sonarProjectKey } : {}),
    verificationPath:
      config.verificationPath === "vortex" ? "Sonar Vortex" : "SonarQube CLI / MCP (Free Tier)",
    status: "idle",
    currentStage: "schedule",
    currentTaskIndex: 0,
    currentStepIndex: 0,
    elapsedHours: 0,
    targetHours: 6.5,
    tokensUsed: 0,
    estimatedCostUsd: 0,
    budgetCapUsd: config.budgetCapUsd,
    crashCount: 0,
    duplicatePrsPrevented: 0,
    lastCheckpointAt: null,
    startedAt: "",
    tasks: [],
    checkpoints: [],
    logs: [],
    metrics: {
      qualityGateBefore: "UNKNOWN",
      qualityGateAfter: "UNKNOWN",
      bugsBefore: 0,
      bugsAfter: 0,
      codeSmellsBefore: 0,
      codeSmellsAfter: 0,
      cognitiveComplexityHotspotsBefore: 0,
      cognitiveComplexityHotspotsAfter: 0,
      coveragePercentBefore: 0,
      coveragePercentAfter: 0,
      duplicatedLinesDensityBefore: 0,
      duplicatedLinesDensityAfter: 0,
      verificationPath:
        config.verificationPath === "vortex" ? "Sonar Vortex" : "SonarQube CLI / MCP (Free Tier)",
    },
  };
}
