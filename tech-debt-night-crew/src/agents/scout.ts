import type { ScoutFinding, SonarMetricsSnapshot, WorkerConfig } from "../types.js";
import { fetchOpenIssues, fetchProjectMeasures, qualityGatePasses } from "../lib/sonarqube.js";

export interface ScoutResult {
  findings: ScoutFinding[];
  gatePassing: boolean;
  measures: Partial<SonarMetricsSnapshot>;
}

/**
 * Read-only SonarQube Cloud discovery agent.
 * Never modifies repository files or external state.
 */
export async function scoutRepository(config: WorkerConfig): Promise<ScoutResult> {
  const [findings, gatePassing, measures] = await Promise.all([
    fetchOpenIssues(config, config.baseBranch),
    qualityGatePasses(config, config.baseBranch),
    fetchProjectMeasures(config, config.baseBranch),
  ]);
  return { findings, gatePassing, measures };
}
