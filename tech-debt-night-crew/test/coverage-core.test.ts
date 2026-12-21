import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { writeMorningReport } from "../src/agents/reporter.js";
import { scoutRepository } from "../src/agents/scout.js";
import { verify } from "../src/agents/verifier.js";
import { loadWorkerConfig } from "../src/lib/config.js";
import { assertSafeCommandArgs, buildSanitizedChildEnv, runCommand } from "../src/lib/exec.js";
import { assertValidBranchName, commitAndPushBranch, getWorktreeDiff, isGitRepository } from "../src/lib/git.js";
import { NightShiftLogger } from "../src/lib/logger.js";
import {
  fetchOpenIssues,
  fetchProjectMeasures,
  isNonMainBranchForbiddenError,
  qualityGatePasses,
  waitForCeTask,
} from "../src/lib/sonarqube.js";
import type { RunState } from "../src/types.js";

test("NightShiftLogger appends redacted JSONL entries and maps agent roles", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-log-"));
  try {
    const logPath = path.join(dir, "night-shift.log");
    const logger = new NightShiftLogger(logPath);
    const entry = await logger.append({
      runId: "run-log-1",
      taskId: "task-1",
      agent: "TirionWorker",
      severity: "WARN",
      action: "patch",
      result: "Used token ghp_1234567890abcdefghij123456",
      verification: "tests=true",
      recoveryEvent: "recovered",
      humanIntervention: "none",
    });
    assert.equal(entry.agent, "Tirion");
    assert.equal(entry.message.includes("ghp_"), false);

    const raw = await fs.readFile(logPath, "utf8");
    const line = JSON.parse(raw.trim()) as { result: string; agent: string };
    assert.equal(line.result.includes("ghp_"), false);
    assert.equal(line.agent, "TirionWorker");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("writeMorningReport emits markdown and JSON manifest", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-rep-"));
  try {
    const now = new Date().toISOString();
    const state: RunState = {
      runId: "run-rep-1",
      githubRepo: "org/repo",
      sonarProjectKey: "org_repo",
      startedAt: now,
      heartbeatAt: now,
      pid: process.pid,
      status: "completed",
      currentStage: "reporter",
      currentTaskId: null,
      currentStepIndex: 1,
      stepIndex: 1,
      stopRequested: false,
      completedSteps: [],
      outcomes: [],
      tasks: [
        {
          id: "task-esc",
          sonarKey: "k-esc",
          rule: "typescript:S1234",
          severity: "MAJOR",
          type: "CODE_SMELL",
          filePath: "src/foo.ts",
          line: 10,
          title: "Escalated finding",
          blastRadius: "medium",
          branchName: "night-shift/esc",
          idempotencyKey: "run-rep-1:task-esc:open-pr",
          attemptCount: 3,
          maxAttempts: 3,
          outcome: "needs_human_review",
          failureReason: "Gate still failing",
          tokensUsed: 100,
        },
        {
          id: "task-skip",
          sonarKey: "k-skip",
          rule: "typescript:S5659",
          severity: "CRITICAL",
          type: "CODE_SMELL",
          filePath: "src/auth/jwt.ts",
          line: 1,
          title: "Auth issue",
          blastRadius: "blocked",
          skipReason: "Protected path",
          branchName: "night-shift/skip",
          idempotencyKey: "run-rep-1:task-skip:open-pr",
          attemptCount: 0,
          maxAttempts: 3,
          outcome: "skipped",
          tokensUsed: 0,
        },
      ],
      checkpoints: [],
      logs: [],
      metrics: {
        qualityGateBefore: "FAILED",
        qualityGateAfter: "OK",
        bugsBefore: 2,
        bugsAfter: 0,
        codeSmellsBefore: 3,
        codeSmellsAfter: 1,
        cognitiveComplexityHotspotsBefore: 2,
        cognitiveComplexityHotspotsAfter: 1,
        coveragePercentBefore: 70,
        coveragePercentAfter: 85,
        duplicatedLinesDensityBefore: 2,
        duplicatedLinesDensityAfter: 1,
        verificationPath: "SonarQube CLI / MCP (Free Tier)",
      },
      tokensUsed: 100,
      estimatedCostUsd: 0.01,
      budgetCapUsd: 20,
      targetHours: 6.5,
      crashCount: 0,
      duplicatePrsPrevented: 0,
      lastCheckpointAt: now,
    };
    await writeMorningReport(state, dir);
    const md = await fs.readFile(path.join(dir, "morning-report.md"), "utf8");
    const json = JSON.parse(await fs.readFile(path.join(dir, "run-summary.json"), "utf8")) as {
      runId: string;
    };
    assert.ok(md.includes("Needs Human Review (1)"));
    assert.ok(md.includes("Protected Path Exclusions (1)"));
    assert.equal(json.runId, "run-rep-1");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("exec helpers sanitize env and reject unsafe cmd arguments", async () => {
  const prev = process.env.SONARQUBE_TOKEN;
  process.env.SONARQUBE_TOKEN = "sqp_secret_should_not_leak";
  try {
    const clean = buildSanitizedChildEnv({ CI: "true" });
    assert.equal(clean.SONARQUBE_TOKEN, undefined);
    assert.equal(clean.CI, "true");
  } finally {
    if (prev === undefined) delete process.env.SONARQUBE_TOKEN;
    else process.env.SONARQUBE_TOKEN = prev;
  }

  assert.throws(() => assertSafeCommandArgs(["ok", "bad&whoami"]));
  assert.doesNotThrow(() => assertSafeCommandArgs(["test", "--run"]));
  assert.throws(() => assertValidBranchName("../evil"));
  assert.throws(() => assertValidBranchName("-option"));
  assert.equal(assertValidBranchName("night-shift/valid-1"), "night-shift/valid-1");

  const failRes = await runCommand("nonexistent_binary_xyz_12345", []);
  assert.notEqual(failRes.exitCode, 0);
});

test("git commitAndPushBranch commits in-scope change and detects committed diff", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-commit-"));
  try {
    assert.equal(await isGitRepository(dir), false);
    await runCommand("git", ["init", "-b", "main"], { cwd: dir });
    await runCommand("git", ["config", "user.email", "test@example.com"], { cwd: dir });
    await runCommand("git", ["config", "user.name", "Test"], { cwd: dir });
    await fs.writeFile(path.join(dir, "app.ts"), "export const a = 1;\n", "utf8");
    await runCommand("git", ["add", "app.ts"], { cwd: dir });
    await runCommand("git", ["commit", "-m", "init"], { cwd: dir });
    await runCommand("git", ["checkout", "-b", "night-shift/fix-app"], { cwd: dir });
    await fs.writeFile(path.join(dir, "app.ts"), "export const a = 2;\n", "utf8");

    const res = await commitAndPushBranch(dir, "night-shift/fix-app", "main", "fix: bump a", "app.ts");
    assert.equal(res.committed, true);
    assert.equal(res.pushed, false);

    const committedDiff = await getWorktreeDiff(dir, "main");
    assert.equal(committedDiff.filesChanged, 1);
    assert.ok(committedDiff.diffLines.some((l) => l.startsWith("+export const a = 2;")));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("sonarqube API client handles issues, gates, measures, CE polling, and 403 detection", async () => {
  assert.equal(
    isNonMainBranchForbiddenError(new Error("Organization is not allowed to access data from non main branches.")),
    true,
  );
  assert.equal(isNonMainBranchForbiddenError(new Error("other error")), false);

  const cfg = loadWorkerConfig({
    sonarUrl: "https://sonarqube.us",
    sonarToken: "sqp_test_token_1234567890",
    sonarProjectKey: "org_proj",
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/api/issues/search")) {
      return new Response(
        JSON.stringify({
          issues: [
            {
              key: "I1",
              component: "org_proj:src/a.ts",
              line: 5,
              rule: "typescript:S1125",
              type: "CODE_SMELL",
              severity: "MINOR",
              message: "Simplify boolean",
            },
            {
              key: "V1",
              component: "org_proj:src/a.ts",
              rule: "typescript:S5659",
              type: "VULNERABILITY",
              severity: "CRITICAL",
              message: "Should be excluded",
            },
          ],
        }),
        { status: 200 },
      );
    }
    if (url.includes("/api/qualitygates/project_status")) {
      return new Response(JSON.stringify({ projectStatus: { status: "OK" } }), { status: 200 });
    }
    if (url.includes("/api/measures/component")) {
      return new Response(
        JSON.stringify({
          component: {
            measures: [
              { metric: "bugs", value: "0" },
              { metric: "code_smells", value: "1" },
              { metric: "alert_status", value: "OK" },
              { metric: "coverage", value: "88.5" },
            ],
          },
        }),
        { status: 200 },
      );
    }
    if (url.includes("/api/ce/task")) {
      return new Response(JSON.stringify({ task: { status: "SUCCESS" } }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const issues = await fetchOpenIssues(cfg, "main");
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.issueKey, "I1");
    assert.equal(await qualityGatePasses(cfg, "main", 1), true);
    const measures = await fetchProjectMeasures(cfg, "main");
    assert.equal(measures.qualityGateAfter, "OK");
    assert.equal(measures.coveragePercentAfter, 88.5);
    assert.equal(await waitForCeTask(cfg, "ce-1", 5000), true);

    const scouted = await scoutRepository(cfg);
    assert.equal(scouted.gatePassing, true);
    assert.equal(scouted.findings.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("verifier runs target command in sanitized env and handles unconfigured SonarQube cleanly", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-ver-"));
  try {
    const cfg = loadWorkerConfig({
      runsDir: dir,
      sonarToken: "",
      sonarProjectKey: "",
      testCommand: [process.execPath, "-e", "process.exit(0)"],
    });
    const res = await verify(
      {
        taskId: "../safe-name",
        branch: "night-shift/test",
        worktreePath: dir,
        sessionId: "s1",
        diffSummary: "",
        diffLines: [],
        filesChanged: 0,
        tokensUsed: 0,
        estimatedCostUsd: 0,
        exitCode: 0,
        retryable: false,
      },
      cfg,
    );
    assert.equal(res.testsPassed, true);
    assert.equal(res.qualityGatePassed, false);
    assert.ok(res.testOutputPath.startsWith(path.resolve(dir, "test-results")));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
