import { idempotencyKey } from "../lib/idempotency.js";
import type {
  PersistedTaskRecord,
  PlannedTask,
  RiskTier,
  ScoutFinding,
  SonarSeverity,
} from "../types.js";

const SAFE_RULE_PREFIXES = ["typescript:S", "javascript:S", "python:S", "common-"];
const RISKY_PATH_PATTERNS = [
  /(^|\/)auth(\/|$|\.)/i,
  /(^|\/)payments?(\/|$|\.)/i,
  /(^|\/)billing(\/|$|\.)/i,
  /(^|\/)infra(\/|$|\.)/i,
  /(^|\/)secrets?(\/|$|\.)/i,
  /(^|\/)migrations?(\/|$|\.)/i,
  /(^|\/)(crypto|jwt|oauth|rbac|rls)(\/|$|\.)/i,
  /(^|\/)integrations\//i,
  /^\.github\/workflows\//i,
  /(^|\/)dockerfile/i,
  /\.sql$/i,
  /\.env/i,
];

const SEVERITY_ORDER: Record<string, number> = {
  BLOCKER: 0,
  CRITICAL: 1,
  MAJOR: 2,
  MINOR: 3,
  INFO: 4,
};

export function riskTierFor(finding: ScoutFinding): RiskTier {
  const normalized = finding.file.replace(/\\/g, "/");
  if (RISKY_PATH_PATTERNS.some((re) => re.test(normalized))) return "high";
  if (finding.severity === "BLOCKER" || finding.severity === "CRITICAL") return "medium";
  return "low";
}

export function stableTaskId(finding: ScoutFinding): string {
  return `task-${finding.issueKey}`.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function normalizeSeverity(raw: string): SonarSeverity {
  if (raw === "BLOCKER" || raw === "CRITICAL" || raw === "MAJOR" || raw === "MINOR") return raw;
  return "MINOR";
}

function slugBranchName(finding: ScoutFinding): string {
  const ruleSlug = finding.rule.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const keySlug = finding.issueKey.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 10);
  return `night-shift/${ruleSlug}-${keySlug}`;
}

export interface PlanResult {
  selected: PlannedTask | null;
  taskRecords: PersistedTaskRecord[];
}

/**
 * Auditable, deterministic task planner.
 * Classifies risky/security paths as skipped so autonomous workers never touch auth, payment, or infra code.
 */
export function planTasks(
  runId: string,
  findings: ScoutFinding[],
  maxRetries: number,
  alreadyHandledKeys: Set<string>,
): PlanResult {
  const sorted = [...findings].sort(
    (a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9),
  );

  const taskRecords: PersistedTaskRecord[] = [];
  let selected: PlannedTask | null = null;

  for (const finding of sorted) {
    const taskId = stableTaskId(finding);
    const branchName = slugBranchName(finding);
    const key = idempotencyKey(runId, taskId, "open-pr");
    const risk = riskTierFor(finding);
    const allowedRule = SAFE_RULE_PREFIXES.some((prefix) => finding.rule.startsWith(prefix));
    const isBlocked = risk === "high" || !allowedRule;

    const skipReason = risk === "high"
      ? "Protected security or infrastructure boundary. Excluded automatically by planner policy."
      : !allowedRule
        ? `Rule prefix "${finding.rule}" is outside the allowed safe automation policy.`
        : undefined;

    taskRecords.push({
      id: taskId,
      sonarKey: finding.issueKey,
      rule: finding.rule,
      severity: normalizeSeverity(finding.severity),
      type: finding.type ?? "CODE_SMELL",
      filePath: finding.file,
      line: finding.line ?? 1,
      title: finding.message,
      blastRadius: isBlocked ? "blocked" : risk === "medium" ? "medium" : "low",
      ...(skipReason ? { skipReason } : {}),
      branchName,
      idempotencyKey: key,
      attemptCount: 0,
      maxAttempts: maxRetries,
      outcome: isBlocked ? "skipped" : "queued",
      tokensUsed: 0,
    });

    if (!selected && !isBlocked && !alreadyHandledKeys.has(key)) {
      selected = {
        taskId,
        finding,
        acceptanceCriteria: `Resolve ${finding.rule} at ${finding.file} with the smallest safe single-file change, without weakening rules or failing tests.`,
        riskTier: risk,
        attempt: 1,
        branchName,
        idempotencyKey: key,
      };
    }
  }

  return { selected, taskRecords };
}
