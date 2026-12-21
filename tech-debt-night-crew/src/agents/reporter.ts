import { promises as fs } from "node:fs";
import path from "node:path";
import { writeJsonAtomic } from "../lib/checkpoint.js";
import type { RunState } from "../types.js";

export function buildMorningReportMarkdown(state: RunState): string {
  const prsOpened = state.tasks.filter((t) => t.outcome === "pr_opened");
  const escalated = state.tasks.filter((t) => t.outcome === "needs_human_review");
  const skipped = state.tasks.filter((t) => t.outcome === "skipped");

  const lines: string[] = [
    `# Morning Report — ${state.runId}`,
    "",
    `- Repository: ${state.githubRepo || "not configured"}`,
    `- SonarQube Project: ${state.sonarProjectKey || "not configured"}`,
    `- Started: ${state.startedAt}`,
    `- Last Heartbeat: ${state.heartbeatAt}`,
    `- Status: ${state.status}`,
    `- Quality Gate: ${state.metrics.qualityGateBefore} -> ${state.metrics.qualityGateAfter}`,
    `- Crash Recoveries: ${state.crashCount} (Duplicate PRs Prevented: ${state.duplicatePrsPrevented})`,
    `- Tokens Consumed: ${state.tokensUsed.toLocaleString()}`,
    `- Estimated Cost: $${state.estimatedCostUsd.toFixed(4)} / $${state.budgetCapUsd.toFixed(2)}`,
    "",
    `## Completed Pull Requests (${prsOpened.length})`,
    ...(prsOpened.length > 0
      ? prsOpened.map(
          (t) =>
            `- PR ${t.prNumber ? `#${t.prNumber}` : "opened"}: \`${t.rule}\` (${t.filePath}) — ${t.title}${t.prUrl ? ` [${t.prUrl}]` : ""}`,
        )
      : ["- None opened yet."]),
    "",
    `## Needs Human Review (${escalated.length})`,
    ...(escalated.length > 0
      ? escalated.map(
          (t) =>
            `- \`${t.rule}\` (${t.filePath}): ${t.failureReason ?? "Failed verification after bounded retries."}`,
        )
      : ["- None escalated."]),
    "",
    `## Protected Path Exclusions (${skipped.length})`,
    ...(skipped.length > 0
      ? skipped.map((t) => `- \`${t.rule}\` (${t.filePath}): ${t.skipReason ?? "Excluded by policy."}`)
      : ["- None."]),
    "",
  ];

  return lines.join("\n");
}

/**
 * Generates an honest, human-readable morning handover report and JSON manifest.
 */
export async function writeMorningReport(state: RunState, runsDir: string): Promise<void> {
  await fs.mkdir(runsDir, { recursive: true });
  const markdown = buildMorningReportMarkdown(state);
  await fs.writeFile(path.join(runsDir, "morning-report.md"), markdown, "utf8");
  await writeJsonAtomic(path.join(runsDir, "run-summary.json"), {
    runId: state.runId,
    githubRepo: state.githubRepo,
    sonarProjectKey: state.sonarProjectKey,
    startedAt: state.startedAt,
    heartbeatAt: state.heartbeatAt,
    status: state.status,
    tokensUsed: state.tokensUsed,
    estimatedCostUsd: state.estimatedCostUsd,
    budgetCapUsd: state.budgetCapUsd,
    crashCount: state.crashCount,
    duplicatePrsPrevented: state.duplicatePrsPrevented,
    metrics: state.metrics,
    outcomes: state.outcomes,
    tasks: state.tasks,
    checkpoints: state.checkpoints,
  });
}
