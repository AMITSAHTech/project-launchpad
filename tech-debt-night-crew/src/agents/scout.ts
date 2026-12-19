import type { ScoutFinding } from "../types.js";
import { fetchOpenIssues, qualityGatePasses } from "../lib/sonarqube.js";

// FR-2: read SonarQube issues + gate status into a structured candidate
// list. Keep this agent read-only - it never writes anything (SRS
// section 5, "read-only discovery by default").
export async function scoutRepository(): Promise<{ findings: ScoutFinding[]; gatePassing: boolean }> {
  const [findings, gatePassing] = await Promise.all([fetchOpenIssues(), qualityGatePasses()]);
  return { findings, gatePassing };
}
