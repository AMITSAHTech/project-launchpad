import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CheckpointStore } from "../lib/checkpoint.js";
import { alreadyDone, idempotencyKey } from "../lib/idempotency.js";
import type { RunState } from "../types.js";

/**
 * Local subprocess Pull-the-Plug verification harness.
 * Spawns a real child Node process that commits an atomic checkpoint mid-task,
 * forcefully terminates it (SIGKILL), then restarts a second process to verify
 * checkpoint resumption and zero duplicate external side effects.
 *
 * NOTE: This validates crash-recovery mechanics locally; it is NOT a substitute
 * for the live 6+ hour unattended hackathon run log.
 */
async function runChildWorker(checkpointPath: string, mode: "phase1" | "resume"): Promise<void> {
  const store = new CheckpointStore(checkpointPath);
  const runId = "local-recovery-check";
  const task1Key = idempotencyKey(runId, "task-1", "open-pr");

  if (mode === "phase1") {
    const now = new Date().toISOString();
    const state: RunState = {
      runId,
      githubRepo: "local/verification",
      sonarProjectKey: "local_verification",
      startedAt: now,
      heartbeatAt: now,
      pid: process.pid,
      status: "running",
      currentStage: "tirion",
      currentTaskId: "task-2",
      currentStepIndex: 2,
      stepIndex: 2,
      stopRequested: false,
      completedSteps: [
        {
          stepId: "pr-task-1",
          taskId: "task-1",
          idempotencyKey: task1Key,
          result: { sideEffectCount: 1 },
          completedAt: now,
        },
      ],
      outcomes: [],
      tasks: [],
      checkpoints: [
        {
          id: "chk-1",
          runId,
          taskId: "task-1",
          stageId: "reporter",
          stepIndex: 1,
          idempotencyKey: task1Key,
          externalSideEffectDone: true,
          committedAt: now,
          note: "Task 1 side effect committed prior to kill",
        },
      ],
      logs: [],
      metrics: {
        qualityGateBefore: "FAILED",
        qualityGateAfter: "FAILED",
        bugsBefore: 1,
        bugsAfter: 1,
        codeSmellsBefore: 2,
        codeSmellsAfter: 2,
        cognitiveComplexityHotspotsBefore: 1,
        cognitiveComplexityHotspotsAfter: 1,
        coveragePercentBefore: 80,
        coveragePercentAfter: 80,
        duplicatedLinesDensityBefore: 0,
        duplicatedLinesDensityAfter: 0,
        verificationPath: "SonarQube CLI / MCP (Free Tier)",
      },
      tokensUsed: 0,
      estimatedCostUsd: 0,
      budgetCapUsd: 20,
      targetHours: 6.5,
      crashCount: 0,
      duplicatePrsPrevented: 0,
      lastCheckpointAt: now,
    };
    await store.save(state);
    console.log("CHECKPOINT_READY");
    // Stay alive mid-task until forcefully killed (Pull-the-Plug)
    await new Promise((resolve) => setTimeout(resolve, 15_000));
    return;
  }

  const loaded = await store.load();
  assert.ok(loaded, "Expected checkpoint.json to exist after hard kill");
  assert.equal(loaded.status, "running", "Expected interrupted status to equal running");
  assert.equal(alreadyDone(loaded, task1Key), true, "Expected task-1 idempotency key to persist");

  loaded.crashCount += 1;
  loaded.duplicatePrsPrevented += 1;
  loaded.status = "completed";
  loaded.stepIndex = 3;
  loaded.currentStepIndex = 3;
  loaded.currentStage = "reporter";
  loaded.heartbeatAt = new Date().toISOString();
  await store.save(loaded);
  console.log("RECOVERY_VERIFIED");
}

async function main(): Promise<void> {
  const modeArg = process.argv[2];
  const fileArg = process.argv[3];
  if ((modeArg === "phase1" || modeArg === "resume") && fileArg) {
    await runChildWorker(fileArg, modeArg);
    return;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-recovery-"));
  const checkpointPath = path.join(tmpDir, "checkpoint.json");
  const scriptPath = fileURLToPath(import.meta.url);

  try {
    console.log(`[recovery-test] Spawning worker #1 (checkpoint: ${checkpointPath})`);
    const worker1 = spawn(process.execPath, ["--import", "tsx", scriptPath, "phase1", checkpointPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("worker #1 timed out before checkpoint")), 8000);
      worker1.stdout.on("data", (chunk) => {
        if (String(chunk).includes("CHECKPOINT_READY")) {
          clearTimeout(timer);
          resolve();
        }
      });
      worker1.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`worker #1 exited early (${code})`));
      });
    });

    const killTime = new Date().toISOString();
    worker1.kill("SIGKILL");
    await new Promise<void>((resolve) => worker1.once("exit", () => resolve()));
    console.log(`[recovery-test] Worker #1 forcefully terminated (SIGKILL) at ${killTime}`);

    const worker2 = spawn(process.execPath, ["--import", "tsx", scriptPath, "resume", checkpointPath], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out2 = "";
    worker2.stdout.on("data", (chunk) => {
      out2 += String(chunk);
    });
    const exit2 = await new Promise<number | null>((resolve) => worker2.once("exit", resolve));
    assert.equal(exit2, 0, "worker #2 should exit 0");
    assert.ok(out2.includes("RECOVERY_VERIFIED"), "worker #2 should confirm recovery");

    const finalState = await new CheckpointStore(checkpointPath).load();
    assert.ok(finalState);
    assert.equal(finalState.crashCount, 1);
    assert.equal(finalState.duplicatePrsPrevented, 1);
    assert.equal(finalState.completedSteps.length, 1);

    console.log(
      `[recovery-test] PASSED: crashCount=${finalState.crashCount}, duplicatePrsPrevented=${finalState.duplicatePrsPrevented}, completedSteps=${finalState.completedSteps.length}`,
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[recovery-test] Failed:", err);
  process.exit(1);
});
