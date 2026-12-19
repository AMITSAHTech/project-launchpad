import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { PlannedTask } from "../types.js";

const run = promisify(execFile);

// FR-8 / FR-13: open a reviewable PR, never auto-merge. The orchestrator
// already checks its own idempotency-key ledger before calling this, but
// this function adds a second, independent check against GitHub itself
// (defense in depth) so a second PR is never opened for the same branch
// even if the in-memory/checkpoint state were somehow out of sync.
//
// Requires the GitHub CLI (`gh`) authenticated with a branch-scoped
// token - see .env.example and SRS section 5 (least-privilege tokens).
export async function openPullRequest(branch: string, task: PlannedTask, idempotencyKeyValue: string): Promise<string> {
  try {
    const { stdout: existing } = await run("gh", ["pr", "list", "--head", branch, "--json", "url", "--jq", ".[0].url"]);
    if (existing && existing.trim()) return existing.trim();
  } catch {
    // No existing PR (or `gh pr list` found nothing) - fall through to create.
  }

  const title = `fix: ${task.finding.rule} in ${task.finding.file}`;
  const body = [
    `Automated fix for SonarQube issue ${task.finding.issueKey}.`,
    "",
    `Idempotency key: ${idempotencyKeyValue}`,
    `Risk tier: ${task.riskTier}`,
    "",
    "This PR was opened by the Tech Debt Night Crew and has NOT been merged",
    "automatically. Please review before merging.",
  ].join("\n");

  const { stdout } = await run("gh", [
    "pr",
    "create",
    "--title",
    title,
    "--body",
    body,
    "--head",
    branch,
    "--base",
    "main",
  ]);
  return stdout.trim();
}
