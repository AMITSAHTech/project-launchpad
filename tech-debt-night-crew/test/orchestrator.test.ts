import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { CheckpointStore } from "../src/lib/checkpoint.js";
import { loadWorkerConfig } from "../src/lib/config.js";
import { createFreshState, runOrchestrator } from "../src/orchestrator.js";
import type { PlannedTask, WorkerResult } from "../src/types.js";

function makeTask(id = "task-1"): PlannedTask {
  return {
    taskId: id,
    branchName: `night-shift/${id}`,
    idempotencyKey: `run-o:${id}:open-pr`,
    riskTier: "low",
    attempt: 1,
    maxAttempts: 2,
    acceptanceCriteria: "Clean fix.",
    finding: {
      issueKey: `KEY-${id}`,
      file: "src/foo.ts",
      line: 10,
      rule: "typescript:S1125",
      type: "CODE_SMELL",
      severity: "MINOR",
      message: "Simplify literal boolean.",
    },
  };
}

function makeWorker(dir: string, taskId = "task-1"): WorkerResult {
  return {
    taskId,
    branch: `night-shift/${taskId}`,
    worktreePath: dir,
    sessionId: "sess-1",
    diffSummary: "1 file changed",
    diffLines: ["+const x = true;"],
    filesChanged: 1,
    tokensUsed: 100,
    estimatedCostUsd: 0.01,
    exitCode: 0,
    retryable: false,
  };
}

function baseScout() {
  return {
    gatePassing: false,
    findings: [makeTask().finding],
    measures: {
      bugsAfter: 1,
      codeSmellsAfter: 2,
      cognitiveComplexityHotspotsAfter: 1,
      coveragePercentAfter: 70,
      duplicatedLinesDensityAfter: 1.5,
    },
  };
}

test("runOrchestrator exits cleanly on non-git repo preflight", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-preflight-"));
  try {
    let exitCode: number | undefined;
    const cfg = loadWorkerConfig({ runsDir: dir, targetRepoPath: dir, maxRunHours: 1 });
    const state = await runOrchestrator(cfg, {
      isGitRepository: async () => false,
      exit: (code) => {
        exitCode = code;
      },
    });
    assert.equal(exitCode, 1);
    assert.equal(state.status, "paused");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("runOrchestrator resumes running checkpoint, handles budget cap, and stops cleanly", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-resume-"));
  try {
    const cfg = loadWorkerConfig({
      runsDir: dir,
      targetRepoPath: dir,
      budgetCapUsd: 1,
      maxRunHours: 1,
    });
    const store = new CheckpointStore(path.join(dir, "checkpoint.json"));
    const prior = createFreshState(cfg);
    prior.status = "running";
    prior.estimatedCostUsd = 2;
    await store.save(prior);

    const state = await runOrchestrator(cfg, {
      isGitRepository: async () => true,
      sleep: async () => {},
    });
    assert.equal(state.crashCount, 1);
    assert.equal(state.status, "paused");
    assert.ok(state.logs.some((l) => l.message.includes("Resumed from checkpoint")));
    assert.ok(state.logs.some((l) => l.message.includes("Spend ceiling reached")));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("runOrchestrator handles happy path PR open and Free Tier 403 PR-mode verification with retry", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-happy-"));
  try {
    const cfg = loadWorkerConfig({
      runsDir: dir,
      targetRepoPath: dir,
      maxRetries: 2,
      maxRunHours: 0.001,
      budgetCapUsd: 10,
      githubRepo: "org/repo",
    });

    const task = makeTask("t-ft");
    let verifyCalls = 0;
    const state = await runOrchestrator(cfg, {
      isGitRepository: async () => true,
      scoutRepository: async () => baseScout(),
      planTasks: () => ({
        selected: task,
        taskRecords: [
          {
            id: task.taskId,
            sonarKey: task.finding.issueKey,
            rule: task.finding.rule,
            severity: task.finding.severity,
            type: "CODE_SMELL",
            filePath: task.finding.file,
            line: 10,
            title: task.finding.message,
            blastRadius: "low",
            branchName: task.branchName,
            idempotencyKey: task.idempotencyKey,
            attemptCount: 0,
            maxAttempts: 2,
            outcome: "queued",
            tokensUsed: 0,
          },
        ],
      }),
      runTirionWorker: async () => makeWorker(dir, task.taskId),
      verify: async (_w, _c, prNum) => {
        verifyCalls += 1;
        if (verifyCalls === 1) {
          return {
            taskId: task.taskId,
            testsPassed: true,
            testOutputPath: path.join(dir, "t.log"),
            sonarAnalysisRef: "Free Tier blocks non-main branch API reads",
            qualityGatePassed: false,
            newIssues: [],
          };
        }
        if (verifyCalls === 2) {
          assert.equal(prNum, 9);
          return {
            taskId: task.taskId,
            testsPassed: false,
            testOutputPath: path.join(dir, "t.log"),
            sonarAnalysisRef: "unit test failed",
            sonarAnalysisUrl: "https://sonarqube.us/dashboard?pullRequest=9",
            qualityGatePassed: false,
            newIssues: [],
          };
        }
        process.emit("SIGTERM", "SIGTERM");
        return {
          taskId: task.taskId,
          testsPassed: true,
          testOutputPath: path.join(dir, "t.log"),
          sonarAnalysisRef: "OK",
          sonarAnalysisUrl: "https://sonarqube.us/dashboard?pullRequest=9",
          qualityGatePassed: true,
          newIssues: [],
        };
      },
      commitAndPushBranch: async () => ({ committed: true, pushed: true }),
      openPullRequest: async () => ({
        prUrl: "https://github.com/org/repo/pull/9",
        prNumber: 9,
        reusedExisting: true,
      }),
      sleep: async () => {},
    });

    assert.equal(state.duplicatePrsPrevented, 1);
    assert.equal(state.outcomes[0]?.prNumber, 9);
    assert.equal(state.outcomes[0]?.needsReview, false);
    assert.equal(state.tasks[0]?.outcome, "pr_opened");
    assert.equal(state.status, "paused");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("runOrchestrator handles scout error, idle cycle, dedupe, push failure, and escalation", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-edges-"));
  try {
    const task = makeTask("t-esc");
    const cfg = loadWorkerConfig({
      runsDir: dir,
      targetRepoPath: dir,
      maxRetries: 1,
      maxRunHours: 1,
      budgetCapUsd: 10,
      pollIntervalSeconds: 0,
    });

    let cycle = 0;
    const state = await runOrchestrator(cfg, {
      isGitRepository: async () => true,
      scoutRepository: async () => {
        cycle += 1;
        if (cycle === 1) throw new Error("transient network timeout");
        return baseScout();
      },
      planTasks: () => {
        if (cycle === 2) return { selected: undefined, taskRecords: [] };
        const chosen = cycle === 4 ? makeTask("t-push-fail") : task;
        return {
          selected: chosen,
          taskRecords: [
            {
              id: chosen.taskId,
              sonarKey: chosen.finding.issueKey,
              rule: chosen.finding.rule,
              severity: chosen.finding.severity,
              type: "CODE_SMELL",
              filePath: chosen.finding.file,
              line: 10,
              title: chosen.finding.message,
              blastRadius: "low",
              branchName: chosen.branchName,
              idempotencyKey: chosen.idempotencyKey,
              attemptCount: 0,
              maxAttempts: 1,
              outcome: "queued",
              tokensUsed: 0,
            },
          ],
        };
      },
      runTirionWorker: async () => makeWorker(dir, task.taskId),
      verify: async () => ({
        taskId: task.taskId,
        testsPassed: true,
        testOutputPath: path.join(dir, "t.log"),
        sonarAnalysisRef: "ok",
        qualityGatePassed: cycle === 4,
        newIssues: [],
      }),
      commitAndPushBranch: async () => {
        if (cycle === 4) {
          process.emit("SIGTERM", "SIGTERM");
          return { committed: true, pushed: false, error: "remote rejected" };
        }
        return { committed: true, pushed: true };
      },
      openPullRequest: async () => ({
        prUrl: "https://github.com/org/repo/pull/10",
        prNumber: 10,
        reusedExisting: false,
      }),
      sleep: async () => {},
    });

    assert.ok(state.logs.some((l) => l.agent === "Scout" && l.severity === "ERROR"));
    assert.ok(state.logs.some((l) => l.message.includes("No new eligible safe tasks")));
    assert.ok(state.logs.some((l) => l.message.includes("Verification did not pass")));
    assert.ok(state.logs.some((l) => l.message.includes("remote rejected")));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("runOrchestrator skips already-completed task to prevent duplicate PR and opens fresh PR on pass", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-dedupe-"));
  try {
    const taskDup = makeTask("t-dup");
    const taskOk = makeTask("t-ok");
    const cfg = loadWorkerConfig({
      runsDir: dir,
      targetRepoPath: dir,
      maxRetries: 1,
      maxRunHours: 1,
      budgetCapUsd: 10,
      pollIntervalSeconds: 0,
    });
    const store = new CheckpointStore(path.join(dir, "checkpoint.json"));
    const prior = createFreshState(cfg);
    prior.status = "paused";
    prior.completedSteps.push({
      stepId: "pr-t-dup",
      taskId: taskDup.taskId,
      idempotencyKey: taskDup.idempotencyKey,
      result: { prUrl: "https://github.com/org/repo/pull/1" },
      completedAt: new Date().toISOString(),
    });
    await store.save(prior);

    let step = 0;
    const state = await runOrchestrator(cfg, {
      isGitRepository: async () => true,
      scoutRepository: async () => baseScout(),
      planTasks: () => {
        step += 1;
        const chosen = step === 1 ? taskDup : taskOk;
        return {
          selected: chosen,
          taskRecords: [
            {
              id: chosen.taskId,
              sonarKey: chosen.finding.issueKey,
              rule: chosen.finding.rule,
              severity: chosen.finding.severity,
              type: "CODE_SMELL",
              filePath: chosen.finding.file,
              line: 10,
              title: chosen.finding.message,
              blastRadius: "low",
              branchName: chosen.branchName,
              idempotencyKey: chosen.idempotencyKey,
              attemptCount: 0,
              maxAttempts: 1,
              outcome: "queued",
              tokensUsed: 0,
            },
          ],
        };
      },
      runTirionWorker: async () => makeWorker(dir, taskOk.taskId),
      verify: async () => ({
        taskId: taskOk.taskId,
        testsPassed: true,
        testOutputPath: path.join(dir, "t.log"),
        sonarAnalysisRef: "OK",
        qualityGatePassed: true,
        newIssues: [],
      }),
      commitAndPushBranch: async () => ({ committed: true, pushed: true }),
      openPullRequest: async () => {
        process.emit("SIGTERM", "SIGTERM");
        return {
          prUrl: "https://github.com/org/repo/pull/11",
          prNumber: 11,
          reusedExisting: false,
        };
      },
      sleep: async () => {},
    });

    assert.equal(state.duplicatePrsPrevented, 1);
    assert.ok(state.logs.some((l) => l.message.includes("Skipped already-completed task")));
    assert.ok(state.outcomes.some((o) => o.prNumber === 11));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
