import type { ScoutFinding, PlannedTask, RiskTier } from "../types.js";

// FR-3: rank candidates by a fixed, inspectable policy and select exactly
// one bounded task per cycle. Keep this policy simple and auditable - a
// judge (or you, at 3am) should be able to read this file and see why a
// task was picked.

const SAFE_RULE_PREFIXES = ["typescript:S", "javascript:S", "python:S", "common-"];
const RISKY_PATH_PATTERNS = [/auth/i, /payment/i, /billing/i, /infra/i, /secrets?/i];

function riskTierFor(finding: ScoutFinding): RiskTier {
  if (RISKY_PATH_PATTERNS.some((re) => re.test(finding.file))) return "high";
  if (finding.severity === "BLOCKER" || finding.severity === "CRITICAL") return "medium";
  return "low";
}

// Deterministic, not random: the same open issue always maps to the same
// taskId, so a resumed run recognises "I already handled this one"
// instead of minting a fresh ID and losing the idempotency guarantee.
function stableTaskId(finding: ScoutFinding): string {
  return `task-${finding.issueKey}`.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export function planNextTask(findings: ScoutFinding[]): PlannedTask | null {
  const safe = findings
    .filter((f) => riskTierFor(f) === "low")
    .filter((f) => SAFE_RULE_PREFIXES.some((p) => f.rule.startsWith(p)));

  if (safe.length === 0) return null;

  const bySeverity: Record<string, number> = { BLOCKER: 0, CRITICAL: 1, MAJOR: 2, MINOR: 3, INFO: 4 };
  const chosen = [...safe].sort((a, b) => (bySeverity[a.severity] ?? 9) - (bySeverity[b.severity] ?? 9))[0];

  return {
    taskId: stableTaskId(chosen),
    finding: chosen,
    acceptanceCriteria: `Resolve ${chosen.rule} at ${chosen.file} without introducing new SonarQube issues or failing tests.`,
    riskTier: "low",
    attempt: 1,
  };
}
