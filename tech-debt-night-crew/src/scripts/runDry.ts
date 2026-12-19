import { randomUUID } from "node:crypto";
import { scoutRepository } from "../agents/scout.js";
import { planNextTask } from "../agents/planner.js";
import { runTirionWorker } from "../agents/tirionWorker.js";
import { verify } from "../agents/verifier.js";
import { openPullRequest } from "../lib/github.js";
import { NightShiftLogger } from "../lib/logger.js";

// Phase 15's milestone: run the whole pipeline once, on one real issue,
// and confirm it produces a real, reviewable output. No checkpointing or
// long-run loop here on purpose - that is orchestrator.ts's job.
async function main(): Promise<void> {
  const runId = randomUUID();
  const logger = new NightShiftLogger("runs/night-shift.log");

  const { findings, gatePassing } = await scoutRepository();
  console.log(`Found ${findings.length} open issues. Gate currently ${gatePassing ? "passing" : "failing"}.`);

  const task = planNextTask(findings);
  if (!task) {
    console.log("No safe task found. Nothing to do on this dry run.");
    return;
  }
  console.log(`Selected task: ${task.taskId} (${task.finding.rule} in ${task.finding.file})`);

  const branch = `night-shift/${task.taskId}`;
  const worker = await runTirionWorker(task, branch);
  console.log(`Tirion finished with exit code ${worker.exitCode}.`);

  const verification = await verify(worker, ["npm", "test"]);
  console.log(`Tests passed: ${verification.testsPassed}. Quality gate passed: ${verification.qualityGatePassed}.`);

  if (verification.testsPassed && verification.qualityGatePassed) {
    const prUrl = await openPullRequest(branch, task, `${runId}:${task.taskId}`);
    console.log(`Opened PR: ${prUrl}`);
    await logger.append({ runId, taskId: task.taskId, agent: "dry-run", action: "complete", result: `PR opened: ${prUrl}`, humanIntervention: "none" });
  } else {
    console.log("Verification failed - in a real run this would retry, then escalate to human review.");
    await logger.append({ runId, taskId: task.taskId, agent: "dry-run", action: "complete", result: "verification failed", humanIntervention: "none" });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
