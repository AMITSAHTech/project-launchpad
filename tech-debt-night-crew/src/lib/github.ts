import { runCommand } from "./exec.js";
import type { PlannedTask } from "../types.js";

export interface PullRequestResult {
  prUrl: string;
  prNumber?: number;
  reusedExisting: boolean;
}

function extractPrNumber(prUrl: string): number | undefined {
  const match = prUrl.match(/\/pull\/(\d+)/);
  return match?.[1] ? Number(match[1]) : undefined;
}

export async function openPullRequest(
  worktreeDir: string,
  branch: string,
  baseBranch: string,
  task: PlannedTask,
  idempotencyKeyValue: string,
  githubRepo?: string,
): Promise<PullRequestResult> {
  const repoArgs = githubRepo ? ["--repo", githubRepo] : [];
  const existing = await runCommand(
    "gh",
    [
      "pr",
      "list",
      ...repoArgs,
      "--head",
      branch,
      "--state",
      "all",
      "--json",
      "url,number",
      "--jq",
      ".[0].url",
    ],
    { cwd: worktreeDir },
  );

  const existingUrl = existing.exitCode === 0 ? existing.stdout.trim() : "";
  if (existingUrl.startsWith("http")) {
    const num = extractPrNumber(existingUrl);
    return {
      prUrl: existingUrl,
      ...(num !== undefined ? { prNumber: num } : {}),
      reusedExisting: true,
    };
  }

  const title = `fix(${task.finding.rule}): resolve issue in ${task.finding.file}`;
  const body = [
    `Automated single-issue remediation for SonarQube finding \`${task.finding.issueKey}\`.`,
    "",
    `- Rule: \`${task.finding.rule}\` (${task.finding.severity})`,
    `- File: \`${task.finding.file}\``,
    `- Risk tier: \`${task.riskTier}\``,
    `- Idempotency key: \`${idempotencyKeyValue}\``,
    "",
    "This pull request was opened by **Tech Debt Night Crew** (Omega + Tirion + SonarQube) and has **not** been auto-merged. Please review the diff and checks before merging.",
  ].join("\n");

  const created = await runCommand(
    "gh",
    [
      "pr",
      "create",
      ...repoArgs,
      "--title",
      title,
      "--body",
      body,
      "--head",
      branch,
      "--base",
      baseBranch,
    ],
    { cwd: worktreeDir },
  );

  if (created.exitCode !== 0) {
    throw new Error(`gh pr create failed: ${created.stderr.trim() || created.stdout.trim()}`);
  }

  const prUrl = created.stdout.trim();
  const prNumber = extractPrNumber(prUrl);
  return {
    prUrl,
    ...(prNumber !== undefined ? { prNumber } : {}),
    reusedExisting: false,
  };
}
