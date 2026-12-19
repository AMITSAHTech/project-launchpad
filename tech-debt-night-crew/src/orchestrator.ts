import { randomUUID } from "node:crypto";
import { CheckpointStore } from "./lib/checkpoint.js";
import { NightShiftLogger } from "./lib/logger.js";
import { idempotencyKey, alreadyDone } from "./lib/idempotency.js";
import { openPullRequest } from "./lib/github.js";
import { scoutRepository } from "./agents/scout.js";
import { planNextTask } from "./agents/planner.js";
import { runTirionWorker } from "./agents/tirionWorker.js";
import { verify } from "./agents/verifier.js";
import { writeMorningReport, type TaskOutcome } from "./agents/reporter.js";
import type { RunState } from "./types.js";

// This file is the full pipeline logic for the 6+ hour unattended run
// (FR-10) and is written to be Omega-agnostic (plain Node/TypeScript) on
// purpose: how you hand its loop to Omega's own long-running/scheduled-
// agent runtime depends on the exact scaffold `omega init` generates on
// your machine, which could not be installed in this project's authoring
// environment (no network access while it was written). See
// OMEGA_INTEGRATION.md before the long run.

const MAX_RETRIES = Number(process.env.MAX_RETRIES ?? 3);
const MAX_TASK_MS = 20 * 60 * 1000; // FR-10: per-task timeout
const MAX_RUN_MS = Number(process.env.MAX_RUN_HOURS ?? 6.5) * 60 * 60 * 1000;
const CHECKPOINT_PATH = "runs/checkpoint.json";
const TEST_COMMAND = ["npm", "test"]; // adjust to your target repo's real test command

const checkpoint = new CheckpointStore(CHECKPOINT_PATH);
const logger = new NightShiftLogger("runs/night-shift.log");

async function loadOrCreateState(): Promise<RunState> {
  const existing = await checkpoint.load();
  if (existing) {
    await logger.append({
      runId: existing.runId,
      agent: "orchestrator",
      action: "resume",
      result: `resumed from step ${existing.currentStep ?? "start"}`,
      recoveryEvent: `restarted at ${new Date().toISOString()}`,
      humanIntervention: "none",
    });
    return existing;
  }
  const fresh: RunState = {
    runId: randomUUID(),
    startedAt: new Date().toISOString(),
    currentStep: null,
    completedSteps: [],
    stopRequested: false,
  };
  await checkpoint.save(fresh);
  return fresh;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("step timed out")), ms)),
  ]);
}

async function main(): Promise<void> {
  const state = await loadOrCreateState();
  const startedAt = Date.now();
  const outcomes: TaskOutcome[] = [];

  await logger.append({ runId: state.runId, agent: "orchestrator", action: "start", result: "run started", humanIntervention: "none" });

  while (Date.now() - startedAt < MAX_RUN_MS && !state.stopRequested) {
    const { findings, gatePassing } = await scoutRepository();
    await logger.append({
      runId: state.runId,
      agent: "scout",
      action: "discover",
      result: `${findings.length} open issues, gate ${gatePassing ? "passing" : "failing"}`,
      humanIntervention: "none",
    });

    const task = planNextTask(findings);
    if (!task) {
      await logger.append({ runId: state.runId, agent: "planner", action: "plan", result: "no safe task found this cycle; sleeping", humanIntervention: "none" });
      await sleep(10 * 60 * 1000);
      continue;
    }

    const stepKey = idempotencyKey(state.runId, task.taskId, "open-pr");
    if (alreadyDone(state, stepKey)) {
      // Already handled this exact issue on a prior pass before a crash -
      // the planner's stable task IDs (planner.ts) mean this check works
      // across a restart, not just within one process lifetime.
      continue;
    }

    state.currentStep = task.taskId;
    await checkpoint.save(state);

    const branch = `night-shift/${task.taskId}`;
    let attempt = 1;
    let worker = await runTirionWorker(task, branch);
    let verification = await withTimeout(verify(worker, TEST_COMMAND), MAX_TASK_MS);

    while (!(verification.testsPassed && verification.qualityGatePassed) && attempt < MAX_RETRIES) {
      attempt += 1;
      await logger.append({
        runId: state.runId,
        taskId: task.taskId,
        agent: "verifier",
        action: "retry",
        result: `attempt ${attempt} of ${MAX_RETRIES}`,
        humanIntervention: "none",
      });
      worker = await runTirionWorker({ ...task, attempt }, branch);
      verification = await withTimeout(verify(worker, TEST_COMMAND), MAX_TASK_MS);
    }

    const passed = verification.testsPassed && verification.qualityGatePassed;
    let prUrl: string | undefined;

    if (passed) {
      prUrl = await openPullRequest(branch, task, stepKey);
      state.completedSteps.push({
        stepId: `pr-${task.taskId}`,
        taskId: task.taskId,
        idempotencyKey: stepKey,
        result: { prUrl },
        completedAt: new Date().toISOString(),
      });
    }

    outcomes.push({ taskId: task.taskId, verification, prUrl, needsReview: !passed });
    await logger.append({
      runId: state.runId,
      taskId: task.taskId,
      agent: "reporter",
      action: passed ? "open-pr" : "escalate",
      result: passed ? `PR opened: ${prUrl}` : "needs human review after bounded retries",
      verification: `tests=${verification.testsPassed} gate=${verification.qualityGatePassed}`,
      humanIntervention: "none",
    });

    state.currentStep = null;
    await checkpoint.save(state);
  }

  await writeMorningReport(state, outcomes);
  await logger.append({ runId: state.runId, agent: "orchestrator", action: "stop", result: "run ended", humanIntervention: "none" });
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
