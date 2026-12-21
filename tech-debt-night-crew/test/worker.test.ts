import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { planTasks, stableTaskId } from "../src/agents/planner.js";
import { buildMorningReportMarkdown } from "../src/agents/reporter.js";
import { CheckpointStore, toLiveRunStatePayload } from "../src/lib/checkpoint.js";
import { loadWorkerConfig } from "../src/lib/config.js";
import { commitAndPushBranch, ensureTaskWorktree, getWorktreeDiff, isPathInTaskScope } from "../src/lib/git.js";
import { runCommand } from "../src/lib/exec.js";
import { alreadyDone, idempotencyKey } from "../src/lib/idempotency.js";
import { redactSecrets } from "../src/lib/logger.js";
import { buildNightCrewOmegaApp, describeOmegaCrew } from "../src/omegaRuntime.js";
import type { RunState, ScoutFinding } from "../src/types.js";

function makeBaseState(runId = "run-test-01"): RunState {
  const now = new Date().toISOString();
  return {
    runId,
    githubRepo: "org/repo",
    sonarProjectKey: "org_repo",
    startedAt: now,
    heartbeatAt: now,
    pid: process.pid,
    status: "running",
    currentStage: "schedule",
    currentTaskId: null,
    currentStepIndex: 0,
    stepIndex: 0,
    stopRequested: false,
    completedSteps: [],
    outcomes: [],
    tasks: [],
    checkpoints: [],
    logs: [],
    metrics: {
      qualityGateBefore: "FAILED",
      qualityGateAfter: "FAILED",
      bugsBefore: 1,
      bugsAfter: 1,
      codeSmellsBefore: 3,
      codeSmellsAfter: 3,
      cognitiveComplexityHotspotsBefore: 2,
      cognitiveComplexityHotspotsAfter: 2,
      coveragePercentBefore: 70,
      coveragePercentAfter: 70,
      duplicatedLinesDensityBefore: 2.5,
      duplicatedLinesDensityAfter: 2.5,
      verificationPath: "SonarQube CLI / MCP (Free Tier)",
    },
    tokensUsed: 0,
    estimatedCostUsd: 0,
    budgetCapUsd: 10,
    targetHours: 6.5,
    crashCount: 0,
    duplicatePrsPrevented: 0,
    lastCheckpointAt: null,
  };
}

test("CheckpointStore persists atomically and reloads cleanly after restart", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-chk-"));
  try {
    const file = path.join(dir, "checkpoint.json");
    const store = new CheckpointStore(file);
    assert.equal(await store.load(), null);

    const state = makeBaseState();
    state.stepIndex = 4;
    state.completedSteps.push({
      stepId: "pr-task-1",
      taskId: "task-1",
      idempotencyKey: idempotencyKey(state.runId, "task-1", "open-pr"),
      result: { prUrl: "https://github.com/org/repo/pull/1" },
      completedAt: new Date().toISOString(),
    });
    await store.save(state);

    const reloaded = await store.load();
    assert.ok(reloaded);
    assert.equal(reloaded.stepIndex, 4);
    assert.equal(alreadyDone(reloaded, idempotencyKey(state.runId, "task-1", "open-pr")), true);
    assert.equal(alreadyDone(reloaded, idempotencyKey(state.runId, "task-2", "open-pr")), false);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("planTasks excludes protected security paths and skips already-handled keys", () => {
  const findings: ScoutFinding[] = [
    {
      issueKey: "AUTH-1",
      file: "src/auth/jwt.ts",
      rule: "typescript:S5659",
      severity: "CRITICAL",
      message: "JWT secret handling issue",
    },
    {
      issueKey: "PAY-1",
      file: "src/payments/charge.ts",
      rule: "typescript:S2259",
      severity: "BLOCKER",
      message: "Nullable card reference",
    },
    {
      issueKey: "SAFE-1",
      file: "src/mathUtils.ts",
      rule: "typescript:S1125",
      severity: "MINOR",
      message: "Redundant boolean literal",
    },
    {
      issueKey: "SAFE-2",
      file: "src/reportUtils.ts",
      rule: "typescript:S1128",
      severity: "MAJOR",
      message: "Unused import",
    },
  ];

  const first = planTasks("run-1", findings, 3, new Set());
  assert.ok(first.selected);
  assert.equal(first.selected.finding.issueKey, "SAFE-2");
  assert.equal(first.taskRecords.find((t) => t.sonarKey === "AUTH-1")?.outcome, "skipped");
  assert.equal(first.taskRecords.find((t) => t.sonarKey === "PAY-1")?.outcome, "skipped");

  const handled = new Set([idempotencyKey("run-1", stableTaskId(findings[3]!), "open-pr")]);
  const second = planTasks("run-1", findings, 3, handled);
  assert.ok(second.selected);
  assert.equal(second.selected.finding.issueKey, "SAFE-1");
});

test("buildNightCrewOmegaApp registers all five real Omega agents", () => {
  const config = loadWorkerConfig({ omegaModel: "" });
  const app = buildNightCrewOmegaApp(config);
  const crew = describeOmegaCrew(app);
  assert.deepEqual(crew.agentIds, ["scout", "planner", "worker", "verifier", "reporter"]);
  assert.equal(crew.toolNames.length, 5);
});

test("redactSecrets scrubs GitHub, OpenAI, Sonar, and Bearer credentials", () => {
  const raw =
    "ghp_1234567890abcdefghij123456 sk-abcdef12345678901234 sqp_1234567890abcdef1234 Bearer eyJhbGciOiJIUzI1NiJ9.token";
  const redacted = redactSecrets(raw);
  assert.equal(redacted.includes("ghp_"), false);
  assert.equal(redacted.includes("sk-abcdef"), false);
  assert.equal(redacted.includes("sqp_"), false);
  assert.equal(redacted.includes("eyJhbGciOi"), false);
});

test("toLiveRunStatePayload and buildMorningReportMarkdown reflect real state accurately", () => {
  const state = makeBaseState();
  state.tasks.push({
    id: "task-abc",
    sonarKey: "abc",
    rule: "typescript:S1125",
    severity: "MINOR",
    type: "CODE_SMELL",
    filePath: "src/mathUtils.ts",
    line: 9,
    title: "Remove redundant boolean literal",
    blastRadius: "low",
    branchName: "night-shift/typescript-s1125-abc",
    idempotencyKey: "run-test-01:task-abc:open-pr",
    attemptCount: 1,
    maxAttempts: 3,
    outcome: "pr_opened",
    prNumber: 7,
    prUrl: "https://github.com/org/repo/pull/7",
    tokensUsed: 420,
  });

  const payload = toLiveRunStatePayload(state, "cli_mcp");
  assert.equal(payload.runId, "run-test-01");
  assert.equal(payload.tasks.length, 1);
  assert.ok(payload.elapsedHours >= 0);

  const report = buildMorningReportMarkdown(state);
  assert.ok(report.includes("PR #7"));
  assert.ok(report.includes("src/mathUtils.ts"));
});

test("ensureTaskWorktree creates an isolated branch worktree without modifying main", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nc-git-"));
  const repoDir = path.join(root, "repo");
  const worktreesDir = path.join(root, "worktrees");
  try {
    await fs.mkdir(repoDir, { recursive: true });
    await runCommand("git", ["init", "-b", "main"], { cwd: repoDir });
    await runCommand("git", ["config", "user.email", "test@example.com"], { cwd: repoDir });
    await runCommand("git", ["config", "user.name", "Test User"], { cwd: repoDir });
    await fs.writeFile(path.join(repoDir, "index.ts"), "export const v = 1;\n", "utf8");
    await runCommand("git", ["add", "."], { cwd: repoDir });
    await runCommand("git", ["commit", "-m", "initial"], { cwd: repoDir });

    const wt1 = await ensureTaskWorktree(repoDir, worktreesDir, "task-iso-1", "night-shift/iso-1", "main");
    const wt2 = await ensureTaskWorktree(repoDir, worktreesDir, "task-iso-1", "night-shift/iso-1", "main");
    assert.equal(wt1, wt2);

    await fs.writeFile(path.join(wt1, "index.ts"), "export const v = 2;\n", "utf8");
    const diff = await getWorktreeDiff(wt1);
    assert.equal(diff.filesChanged, 1);
    assert.ok(diff.diffLines.some((line) => line.startsWith("+export const v = 2;")));

    const mainContent = await fs.readFile(path.join(repoDir, "index.ts"), "utf8");
    assert.equal(mainContent, "export const v = 1;\n");

    // Scope guard blocks unrelated files, secrets, and CI workflows
    assert.equal(isPathInTaskScope("src/mathUtils.ts", "src/mathUtils.ts"), true);
    assert.equal(isPathInTaskScope("test/mathUtils.test.ts", "src/mathUtils.ts"), true);
    assert.equal(isPathInTaskScope("src/auth/jwt.ts", "src/mathUtils.ts"), false);
    assert.equal(isPathInTaskScope(".github/workflows/ci.yml", "src/mathUtils.ts"), false);
    assert.equal(isPathInTaskScope(".env", "src/mathUtils.ts"), false);

    // commitAndPushBranch rejects out-of-scope edits when targetFile is set
    const blocked = await commitAndPushBranch(
      wt1,
      "night-shift/iso-1",
      "main",
      "bad edit",
      "src/other.ts",
    );
    assert.equal(blocked.committed, false);
    assert.ok(blocked.error?.includes("out-of-scope"));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
