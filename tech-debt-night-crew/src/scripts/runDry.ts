import { randomUUID } from "node:crypto";
import path from "node:path";
import { loadWorkerConfig } from "../lib/config.js";
import { commitAndPushBranch, isGitRepository } from "../lib/git.js";
import { openPullRequest } from "../lib/github.js";
import { NightShiftLogger } from "../lib/logger.js";
import { scoutRepository } from "../agents/scout.js";
import { planTasks } from "../agents/planner.js";
import { runTirionWorker } from "../agents/tirionWorker.js";
import { verify } from "../agents/verifier.js";

/**
 * Single-task live end-to-end verification run against a real SonarQube Cloud project,
 * isolated git worktree, headless Tirion CLI, and branch-scoped GitHub PR.
 */
async function main(): Promise<void> {
  const config = loadWorkerConfig();
  const runId = `dry-${randomUUID().slice(0, 8)}`;
  const logger = new NightShiftLogger(path.join(config.runsDir, "dry-run.log"));

  if (!(await isGitRepository(config.targetRepoPath))) {
    throw new Error(`TARGET_REPO_PATH is not a git repository: ${config.targetRepoPath}`);
  }

  const scout = await scoutRepository(config);
  console.log(
    `[dry-run] Found ${scout.findings.length} open findings; ${config.baseBranch} gate ${scout.gatePassing ? "OK" : "FAILED"}.`,
  );

  const plan = planTasks(runId, scout.findings, config.maxRetries, new Set());
  if (!plan.selected) {
    console.log("[dry-run] No eligible low/medium-risk task found.");
    return;
  }

  const task = plan.selected;
  console.log(`[dry-run] Selected ${task.taskId} (${task.finding.rule} in ${task.finding.file})`);

  const worker = await runTirionWorker(task, config);
  console.log(`[dry-run] Tirion exit=${worker.exitCode}, filesChanged=${worker.filesChanged}`);

  const verification = await verify(worker, config);
  console.log(
    `[dry-run] testsPassed=${verification.testsPassed}, qualityGatePassed=${verification.qualityGatePassed}`,
  );

  if (verification.testsPassed && verification.qualityGatePassed && worker.filesChanged > 0) {
    const gitRes = await commitAndPushBranch(
      worker.worktreePath,
      task.branchName,
      config.baseBranch,
      `fix(${task.finding.rule}): resolve ${task.finding.issueKey}`,
      task.finding.file,
    );
    if (gitRes.pushed) {
      const pr = await openPullRequest(
        worker.worktreePath,
        task.branchName,
        config.baseBranch,
        task,
        task.idempotencyKey,
        config.githubRepo || undefined,
      );
      await logger.append({
        runId,
        taskId: task.taskId,
        agent: "Reporter",
        severity: "INFO",
        action: "dry-run-pr",
        result: `PR ready: ${pr.prUrl}`,
        humanIntervention: "none",
      });
      return;
    }
    throw new Error(gitRes.error ?? "Branch push failed.");
  }

  await logger.append({
    runId,
    taskId: task.taskId,
    agent: "Verifier",
    severity: "WARN",
    action: "dry-run-incomplete",
    result: `Verification failed (tests=${verification.testsPassed}, gate=${verification.qualityGatePassed}, files=${worker.filesChanged})`,
    humanIntervention: "none",
  });
}

main().catch((err) => {
  console.error("[dry-run] Failed:", err);
  process.exit(1);
});
