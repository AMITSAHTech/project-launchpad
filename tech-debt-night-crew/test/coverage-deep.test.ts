import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runTirionWorker } from "../src/agents/tirionWorker.js";
import { verify } from "../src/agents/verifier.js";
import { CheckpointStore } from "../src/lib/checkpoint.js";
import { loadWorkerConfig } from "../src/lib/config.js";
import { runCommand } from "../src/lib/exec.js";
import {
  commitAndPushBranch,
  ensureTaskWorktree,
  isPathInTaskScope,
} from "../src/lib/git.js";
import { openPullRequest } from "../src/lib/github.js";
import {
  fetchOpenIssues,
  fetchProjectMeasures,
  qualityGatePasses,
  triggerAnalysis,
  waitForCeTask,
} from "../src/lib/sonarqube.js";
import { buildNightCrewOmegaApp, describeOmegaCrew } from "../src/omegaRuntime.js";
import {
  createFreshState,
  persist,
  recordCheckpoint,
  withTimeout,
} from "../src/orchestrator.js";
import type { PlannedTask } from "../src/types.js";

function withoutBinaryOnPath(binaryDirMatch: RegExp): { restore: () => void } {
  const prevPath = process.env.PATH;
  const prevWinPath = process.env.Path;
  const sep = path.delimiter;
  if (prevPath !== undefined) {
    process.env.PATH = prevPath
      .split(sep)
      .filter((entry) => !binaryDirMatch.test(entry))
      .join(sep);
  }
  if (prevWinPath !== undefined) {
    process.env.Path = prevWinPath
      .split(sep)
      .filter((entry) => !binaryDirMatch.test(entry))
      .join(sep);
  }
  return {
    restore: () => {
      if (prevPath === undefined) delete process.env.PATH;
      else process.env.PATH = prevPath;
      if (prevWinPath === undefined) delete process.env.Path;
      else process.env.Path = prevWinPath;
    },
  };
}

async function createTempScannerScript(
  dir: string,
  name: string,
  bodyLines: string[],
  exitCode: number,
): Promise<string> {
  if (process.platform === "win32") {
    const scriptPath = path.join(dir, `${name}.cmd`);
    const lines = ["@echo off", ...bodyLines.map((line) => `echo ${line}`), `exit /b ${exitCode}`];
    await fs.writeFile(scriptPath, lines.join("\r\n") + "\r\n", "utf8");
    return scriptPath;
  }
  const scriptPath = path.join(dir, `${name}.sh`);
  const lines = ["#!/bin/sh", ...bodyLines.map((line) => `echo "${line}"`), `exit ${exitCode}`];
  await fs.writeFile(scriptPath, lines.join("\n") + "\n", "utf8");
  await fs.chmod(scriptPath, 0o755);
  return scriptPath;
}

async function initTempGitRepoWithOrigin(): Promise<{
  root: string;
  repoDir: string;
  originDir: string;
  worktreesDir: string;
}> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nc-git-deep-"));
  const repoDir = path.join(root, "repo");
  const originDir = path.join(root, "origin.git");
  const worktreesDir = path.join(root, "worktrees");
  await fs.mkdir(repoDir, { recursive: true });
  await runCommand("git", ["init", "--bare", originDir]);
  await runCommand("git", ["init", "-b", "main"], { cwd: repoDir });
  await runCommand("git", ["config", "user.email", "test@example.com"], { cwd: repoDir });
  await runCommand("git", ["config", "user.name", "Test User"], { cwd: repoDir });
  await fs.mkdir(path.join(repoDir, "src"), { recursive: true });
  await fs.writeFile(path.join(repoDir, "src", "sample.ts"), "export const x = 1;\n", "utf8");
  await runCommand("git", ["add", "src/sample.ts"], { cwd: repoDir });
  await runCommand("git", ["commit", "-m", "initial"], { cwd: repoDir });
  await runCommand("git", ["remote", "add", "origin", originDir], { cwd: repoDir });
  await runCommand("git", ["push", "-u", "origin", "main"], { cwd: repoDir });
  return { root, repoDir, originDir, worktreesDir };
}

test("statusServer in-process routes, Bearer auth, CORS allowlist, OPTIONS, and 500 handling", async () => {
  const tmpRuns = await fs.mkdtemp(path.join(os.tmpdir(), "nc-srv-inproc-"));
  const prevRunsDir = process.env.RUNS_DIR;
  const prevAllowed = process.env.ALLOWED_ORIGINS;
  const prevToken = process.env.STATUS_SERVER_TOKEN;
  const token = "unit-test-status-token-01";

  process.env.RUNS_DIR = tmpRuns;
  process.env.ALLOWED_ORIGINS = "http://127.0.0.1:4173,http://localhost:4173";
  process.env.STATUS_SERVER_TOKEN = token;

  let server: http.Server | undefined;
  try {
    const mod = await import(`../src/statusServer.js?t=${Date.now()}`);
    server = (mod as { createStatusServer: () => http.Server }).createStatusServer();
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;
    const authHeader = { Authorization: `Bearer ${token}` };

    const optAllowed = await fetch(`${base}/run-state`, {
      method: "OPTIONS",
      headers: { Origin: "http://127.0.0.1:4173" },
    });
    assert.equal(optAllowed.status, 204);
    assert.equal(optAllowed.headers.get("access-control-allow-origin"), "http://127.0.0.1:4173");
    assert.equal(optAllowed.headers.get("vary"), "Origin");

    const optBlocked = await fetch(`${base}/run-state`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    });
    assert.equal(optBlocked.status, 204);
    assert.equal(optBlocked.headers.get("access-control-allow-origin"), null);

    const methodNotAllowed = await fetch(`${base}/run-state`, { method: "POST" });
    assert.equal(methodNotAllowed.status, 405);

    const healthEmpty = await fetch(`${base}/health`);
    assert.equal(healthEmpty.status, 200);
    const healthJson = (await healthEmpty.json()) as { ok: boolean; status: string };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.status, "idle");

    assert.equal((await fetch(`${base}/run-state`)).status, 401);
    assert.equal((await fetch(`${base}/run-state`, { headers: { Authorization: "Basic abc" } })).status, 401);
    assert.equal((await fetch(`${base}/run-state`, { headers: { Authorization: "Bearer short" } })).status, 401);
    assert.equal(
      (
        await fetch(`${base}/run-state`, {
          headers: { Authorization: `Bearer ${"x".repeat(token.length)}` },
        })
      ).status,
      401,
    );

    assert.equal((await fetch(`${base}/run-state`, { headers: authHeader })).status, 204);
    assert.equal((await fetch(`${base}/report`, { headers: authHeader })).status, 404);
    assert.equal((await fetch(`${base}/unknown`, { headers: authHeader })).status, 404);

    const emptyLogs = (await (await fetch(`${base}/logs`, { headers: authHeader })).json()) as {
      lines: string[];
    };
    assert.deepEqual(emptyLogs.lines, []);

    await fs.writeFile(
      path.join(tmpRuns, "run-state.json"),
      JSON.stringify({ runId: "run-inproc-1", status: "running", heartbeatAt: "2026-12-21T00:00:00Z" }),
      "utf8",
    );
    await fs.writeFile(path.join(tmpRuns, "night-shift.log"), "line-1\nline-2\n\nline-3\n", "utf8");
    await fs.writeFile(path.join(tmpRuns, "morning-report.md"), "# Report\n", "utf8");

    const healthPop = (await (await fetch(`${base}/health`)).json()) as { runId: string; status: string };
    assert.equal(healthPop.runId, "run-inproc-1");
    assert.equal(healthPop.status, "running");

    const stateRes = await fetch(`${base}/run-state`, { headers: authHeader });
    assert.equal(stateRes.status, 200);

    const logsRes = (await (await fetch(`${base}/logs`, { headers: authHeader })).json()) as {
      lines: string[];
    };
    assert.deepEqual(logsRes.lines, ["line-1", "line-2", "line-3"]);

    const reportRes = await fetch(`${base}/report`, { headers: authHeader });
    assert.equal(reportRes.status, 200);
    assert.equal(await reportRes.text(), "# Report\n");

    await fs.writeFile(path.join(tmpRuns, "run-state.json"), "{not-valid-json", "utf8");
    const errRes = await fetch(`${base}/health`);
    assert.equal(errRes.status, 500);
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (prevRunsDir === undefined) delete process.env.RUNS_DIR;
    else process.env.RUNS_DIR = prevRunsDir;
    if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevAllowed;
    if (prevToken === undefined) delete process.env.STATUS_SERVER_TOKEN;
    else process.env.STATUS_SERVER_TOKEN = prevToken;
    await fs.rm(tmpRuns, { recursive: true, force: true });
  }
});

test("git worktrees, task scope guards, and commit/push edge cases", async () => {
  const { root, repoDir, worktreesDir } = await initTempGitRepoWithOrigin();
  try {
    assert.equal(isPathInTaskScope("src/sample.ts", "src/sample.ts"), true);
    assert.equal(isPathInTaskScope("src/sample.test.ts", "src/sample.ts"), true);
    assert.equal(isPathInTaskScope("src/other.ts", "src/sample.ts"), false);
    assert.equal(isPathInTaskScope(".github/workflows/ci.yml", ".github/workflows/ci.yml"), false);
    assert.equal(isPathInTaskScope(".env.local", ".env.local"), false);

    await assert.rejects(() => ensureTaskWorktree(repoDir, worktreesDir, "t-main", "main", "main"));
    await assert.rejects(() => ensureTaskWorktree(repoDir, worktreesDir, "t-master", "master", "main"));

    const wt1 = await ensureTaskWorktree(repoDir, worktreesDir, "task-1", "night-shift/t1", "main");
    const wt1Again = await ensureTaskWorktree(repoDir, worktreesDir, "task-1", "night-shift/t1", "main");
    assert.equal(wt1, wt1Again);

    // No changes -> committed: false, pushed: false
    const noop = await commitAndPushBranch(wt1, "night-shift/t1", "main", "noop", "src/sample.ts");
    assert.equal(noop.committed, false);
    assert.equal(noop.pushed, false);

    // Forbidden file edit blocked
    await fs.writeFile(path.join(wt1, ".env"), "SECRET=1\n", "utf8");
    const forb = await commitAndPushBranch(wt1, "night-shift/t1", "main", "bad", "src/sample.ts");
    assert.equal(forb.committed, false);
    assert.match(forb.error ?? "", /forbidden/i);
    await fs.unlink(path.join(wt1, ".env"));

    // Out-of-scope file edit blocked
    await fs.writeFile(path.join(wt1, "src", "unrelated.ts"), "export const y = 2;\n", "utf8");
    const oos = await commitAndPushBranch(wt1, "night-shift/t1", "main", "bad", "src/sample.ts");
    assert.equal(oos.committed, false);
    assert.match(oos.error ?? "", /out-of-scope/i);
    await fs.unlink(path.join(wt1, "src", "unrelated.ts"));

    // In-scope uncommitted change -> commit & push to local bare origin
    await fs.writeFile(path.join(wt1, "src", "sample.ts"), "export const x = 2;\n", "utf8");
    const okPush = await commitAndPushBranch(wt1, "night-shift/t1", "main", "fix: x=2", "src/sample.ts");
    assert.equal(okPush.committed, true);
    assert.equal(okPush.pushed, true);

    // Already-committed branch pushed cleanly
    await fs.writeFile(path.join(wt1, "src", "sample.ts"), "export const x = 3;\n", "utf8");
    await runCommand("git", ["add", "src/sample.ts"], { cwd: wt1 });
    await runCommand("git", ["commit", "-m", "fix: x=3"], { cwd: wt1 });
    const preCommittedPush = await commitAndPushBranch(wt1, "night-shift/t1", "main", "fix: x=3", "src/sample.ts");
    assert.equal(preCommittedPush.committed, true);
    assert.equal(preCommittedPush.pushed, true);

    // Already-committed out-of-scope edit blocked
    await fs.writeFile(path.join(wt1, "src", "drift.ts"), "export const z = 1;\n", "utf8");
    await runCommand("git", ["add", "src/drift.ts"], { cwd: wt1 });
    await runCommand("git", ["commit", "-m", "drift"], { cwd: wt1 });
    const preCommittedOos = await commitAndPushBranch(wt1, "night-shift/t1", "main", "drift", "src/sample.ts");
    assert.equal(preCommittedOos.pushed, false);
    assert.match(preCommittedOos.error ?? "", /out-of-scope/i);

    // Recreate worktree from existing branch
    await fs.rm(wt1, { recursive: true, force: true });
    await runCommand("git", ["worktree", "prune"], { cwd: repoDir });
    const wtReused = await ensureTaskWorktree(repoDir, worktreesDir, "task-1-b", "night-shift/t1", "main");
    assert.ok(wtReused.includes("task-1-b"));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("sonarqube client covers validation errors, scanner CLI, PR mode, CE task failures, and measure mappings", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-sq-deep-"));
  const originalFetch = globalThis.fetch;
  try {
    const missingCfg = loadWorkerConfig({ sonarToken: "", sonarProjectKey: "" });
    await assert.rejects(() => fetchOpenIssues(missingCfg, "main"), /credentials missing/i);

    const httpCfg = loadWorkerConfig({
      sonarUrl: "http://insecure.example.com",
      sonarToken: "tok",
      sonarProjectKey: "org_proj",
    });
    await assert.rejects(() => qualityGatePasses(httpCfg, "main"), /must use https/i);

    const okScanner = await createTempScannerScript(
      dir,
      "scanner-ok",
      ["Analysis done. https://sonarqube.us/api/ce/task?id=TASK123"],
      0,
    );
    const cfg = loadWorkerConfig({
      sonarUrl: "https://sonarqube.us",
      sonarToken: "sqp_unit_token_123456",
      sonarProjectKey: "org_proj",
      sonarOrg: "org",
      sonarScannerCmd: okScanner,
    });

    const branchScan = await triggerAnalysis(dir, "night-shift/b1", cfg);
    assert.equal(branchScan.ok, true);
    assert.equal(branchScan.ceTaskId, "TASK123");
    assert.ok(branchScan.analysisUrl?.includes("branch=night-shift%2Fb1"));

    const prScan = await triggerAnalysis(dir, "night-shift/b1", cfg, { number: 42, baseBranch: "main" });
    assert.equal(prScan.ok, true);
    assert.ok(prScan.analysisUrl?.includes("pullRequest=42"));

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes("/api/ce/task?id=FAIL")) {
        return new Response(JSON.stringify({ task: { status: "FAILED" } }), { status: 200 });
      }
      if (url.includes("/api/ce/task?id=HTTPERR")) {
        return new Response("err", { status: 500 });
      }
      if (url.includes("/api/issues/search")) {
        if (url.includes("pullRequest=99")) return new Response("forbidden", { status: 403 });
        return new Response(
          JSON.stringify({
            issues: [
              {
                key: "BUG1",
                component: "src/no-colon.ts",
                rule: "typescript:S1",
                type: "BUG",
                severity: "MAJOR",
                message: "Bug found",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/qualitygates/project_status")) {
        if (url.includes("pullRequest=99")) return new Response("fail", { status: 500 });
        return new Response(JSON.stringify({ projectStatus: { status: "ERROR" } }), { status: 200 });
      }
      if (url.includes("/api/measures/component")) {
        if (url.includes("branch=missing")) return new Response("nope", { status: 404 });
        return new Response(
          JSON.stringify({
            component: {
              measures: [{ metric: "alert_status", value: "ERROR" }],
            },
          }),
          { status: 200 },
        );
      }
      return new Response("", { status: 404 });
    };

    assert.equal(await waitForCeTask(cfg, "FAIL", 5000), false);
    assert.equal(await waitForCeTask(cfg, "HTTPERR", 5000), false);

    const issues = await fetchOpenIssues(cfg, undefined, 42);
    assert.equal(issues[0]?.type, "BUG");
    assert.equal(issues[0]?.file, "src/no-colon.ts");
    await assert.rejects(() => fetchOpenIssues(cfg, undefined, 99), /403/);

    assert.equal(await qualityGatePasses(cfg, "main"), false);
    await assert.rejects(() => qualityGatePasses(cfg, undefined, 99), /500/);

    assert.deepEqual(await fetchProjectMeasures(cfg, "missing"), {});
    const errMeasures = await fetchProjectMeasures(cfg, "main");
    assert.equal(errMeasures.qualityGateAfter, "FAILED");
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("verifier covers auto-analysis hint, generic failure, success with CE task, and Free Tier 403", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-ver-deep-"));
  const originalFetch = globalThis.fetch;
  try {
    const autoScan = await createTempScannerScript(
      dir,
      "scanner-auto",
      ["Automatic Analysis is enabled on this project"],
      1,
    );
    const failScan = await createTempScannerScript(dir, "scanner-fail", ["boom scanner failure"], 2);
    const okScan = await createTempScannerScript(
      dir,
      "scanner-ok",
      ["Done https://sonarqube.us/api/ce/task?id=CE_OK"],
      0,
    );

    const baseWorker = {
      taskId: "task-v1",
      branch: "night-shift/v1",
      worktreePath: dir,
      sessionId: "s1",
      diffSummary: "1 file changed",
      diffLines: [],
      filesChanged: 1,
      tokensUsed: 10,
      estimatedCostUsd: 0.001,
      exitCode: 0,
      retryable: false,
    };

    const autoCfg = loadWorkerConfig({
      runsDir: dir,
      sonarUrl: "https://sonarqube.us",
      sonarToken: "sqp_unit_token_123456",
      sonarProjectKey: "org_proj",
      sonarScannerCmd: autoScan,
      testCommand: [process.execPath, "-e", "process.exit(0)"],
    });
    const autoRes = await verify(baseWorker, autoCfg);
    assert.equal(autoRes.qualityGatePassed, false);
    assert.match(autoRes.sonarAnalysisRef, /Automatic Analysis is enabled/i);

    const failRes = await verify(baseWorker, { ...autoCfg, sonarScannerCmd: failScan });
    assert.equal(failRes.qualityGatePassed, false);
    assert.match(failRes.sonarAnalysisRef, /Scanner exited non-zero/i);

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes("/api/ce/task")) {
        return new Response(JSON.stringify({ task: { status: "SUCCESS" } }), { status: 200 });
      }
      if (url.includes("pullRequest=7")) {
        if (url.includes("/api/issues/search")) {
          return new Response(JSON.stringify({ issues: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ projectStatus: { status: "OK" } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ errors: [{ msg: "Organization is not allowed to access data from non main branches." }] }),
        { status: 403 },
      );
    };

    const okCfg = { ...autoCfg, sonarScannerCmd: okScan };
    const freeTierRes = await verify(baseWorker, okCfg);
    assert.equal(freeTierRes.qualityGatePassed, false);
    assert.match(freeTierRes.sonarAnalysisRef, /Free Tier blocks non-main/i);

    const prRes = await verify(baseWorker, okCfg, 7);
    assert.equal(prRes.testsPassed, true);
    assert.equal(prRes.qualityGatePassed, true);
    assert.ok(prRes.sonarAnalysisUrl?.includes("pullRequest=7"));
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("tirionWorker builds isolated worktree, reads turn telemetry, and never leaks worker tokens", async () => {
  const { root, repoDir, worktreesDir } = await initTempGitRepoWithOrigin();
  const runsDir = path.join(root, "runs");
  const { restore } = withoutBinaryOnPath(/tirion/i);
  try {
    const task: PlannedTask = {
      taskId: "sess_demo-1",
      branchName: "night-shift/tirion-1",
      idempotencyKey: "run-1:sess_demo-1:open-pr",
      riskTier: "low",
      attempt: 1,
      maxAttempts: 3,
      acceptanceCriteria: "Fix single line cleanly.",
      finding: {
        issueKey: "K1",
        file: "src/sample.ts",
        line: 1,
        rule: "typescript:S1125",
        type: "CODE_SMELL",
        severity: "MINOR",
        message: "Simplify literal boolean.",
      },
    };

    const resultDir = path.join(runsDir, "tirion-results");
    await fs.mkdir(resultDir, { recursive: true });
    await fs.writeFile(
      path.join(resultDir, "nc-sess_demo-1-a1.json"),
      JSON.stringify({
        session_id: "sess-from-json",
        usage: { turn: { input_tokens: 120, output_tokens: 30, estimated_usd_micros: 2500 } },
      }),
      "utf8",
    );

    const cfg = loadWorkerConfig({
      targetRepoPath: repoDir,
      worktreesDir,
      runsDir,
      baseBranch: "main",
      tirionProviderProfile: "google",
      tirionModel: "gemini-3.5-flash-lite",
      tirionTimeoutSeconds: 10,
    });

    const result = await runTirionWorker(task, cfg, "Previous gate failed on line 1");
    assert.equal(result.sessionId, "sess-from-json");
    assert.equal(result.tokensUsed, 150);
    assert.equal(result.estimatedCostUsd, 0.0025);
    assert.ok(result.worktreePath.includes("sess_demo-1"));
  } finally {
    restore();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("github openPullRequest throws clearly when gh CLI is unavailable", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-gh-deep-"));
  const { restore } = withoutBinaryOnPath(/github cli/i);
  try {
    const task: PlannedTask = {
      taskId: "t-gh",
      branchName: "night-shift/gh-1",
      idempotencyKey: "run-1:t-gh:open-pr",
      riskTier: "low",
      attempt: 1,
      maxAttempts: 3,
      acceptanceCriteria: "Fix",
      finding: {
        issueKey: "K1",
        file: "src/a.ts",
        rule: "typescript:S1",
        type: "CODE_SMELL",
        severity: "MINOR",
        message: "msg",
      },
    };
    await assert.rejects(
      () => openPullRequest(dir, "night-shift/gh-1", "main", task, task.idempotencyKey, "org/repo"),
      /gh pr create failed/i,
    );
  } finally {
    restore();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("omegaRuntime registers all 5 crew agents and executes tool handlers cleanly", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-omega-tools-"));
  const originalFetch = globalThis.fetch;
  try {
    const cfg = loadWorkerConfig({
      runsDir: dir,
      sonarUrl: "https://sonarqube.us",
      sonarToken: "sqp_unit_token_123456",
      sonarProjectKey: "org_proj",
      testCommand: [process.execPath, "-e", "process.exit(0)"],
    });

    const app = buildNightCrewOmegaApp(cfg);
    const crew = describeOmegaCrew(app);
    assert.deepEqual(crew.agentIds, ["scout", "planner", "worker", "verifier", "reporter"]);

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes("/api/issues/search")) {
        return new Response(
          JSON.stringify({
            issues: [
              {
                key: "O1",
                component: "org_proj:src/util.ts",
                rule: "typescript:S1125",
                type: "CODE_SMELL",
                severity: "MINOR",
                message: "Simplify boolean",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/qualitygates/project_status")) {
        return new Response(JSON.stringify({ projectStatus: { status: "OK" } }), { status: 200 });
      }
      return new Response(JSON.stringify({ component: { measures: [] } }), { status: 200 });
    };

    const registry = (
      app as unknown as {
        tools: { get(name: string): { execute(input: Record<string, unknown>): Promise<unknown> } | undefined };
      }
    ).tools;

    const scoutTool = registry.get("scout_sonarqube");
    assert.ok(scoutTool);
    const scoutOut = (await scoutTool.execute({})) as { findingCount: number; gatePassing: boolean };
    assert.equal(scoutOut.findingCount, 1);
    assert.equal(scoutOut.gatePassing, true);

    const planTool = registry.get("plan_safe_task");
    assert.ok(planTool);
    const planOut = (await planTool.execute({
      runId: "run-o1",
      findingsJson: JSON.stringify([
        { issueKey: "O1", file: "src/util.ts", rule: "typescript:S1125", severity: "MINOR", message: "m" },
      ]),
      handledKeysJson: "[]",
    })) as { hasSelected: boolean };
    assert.equal(planOut.hasSelected, true);
    await assert.rejects(() => planTool.execute({ runId: 123 }), /Expected string/i);

    const verifyTool = registry.get("verify_quality_gate");
    assert.ok(verifyTool);
    const verifyOut = (await verifyTool.execute({
      workerJson: JSON.stringify({
        taskId: "t-ver",
        branch: "night-shift/v",
        worktreePath: dir,
        sessionId: "s",
        diffSummary: "",
        diffLines: [],
        filesChanged: 0,
        tokensUsed: 0,
        estimatedCostUsd: 0,
        exitCode: 0,
        retryable: false,
      }),
    })) as { testsPassed: boolean };
    assert.equal(verifyOut.testsPassed, true);

    const reportTool = registry.get("write_morning_report");
    assert.ok(reportTool);
    const fresh = createFreshState(cfg);
    const reportOut = (await reportTool.execute({ stateJson: JSON.stringify(fresh) })) as {
      reportWritten: boolean;
    };
    assert.equal(reportOut.reportWritten, true);

    const tirionTool = registry.get("run_tirion_fix");
    assert.ok(tirionTool);
    const { root: tRoot, repoDir: tRepo, worktreesDir: tWt } = await initTempGitRepoWithOrigin();
    const { restore: restoreTirion } = withoutBinaryOnPath(/tirion/i);
    try {
      const tCfg = loadWorkerConfig({
        targetRepoPath: tRepo,
        worktreesDir: tWt,
        runsDir: path.join(tRoot, "runs"),
        baseBranch: "main",
        tirionTimeoutSeconds: 5,
      });
      const tApp = buildNightCrewOmegaApp(tCfg);
      const tReg = (
        tApp as unknown as {
          tools: { get(name: string): { execute(input: Record<string, unknown>): Promise<unknown> } | undefined };
        }
      ).tools;
      const tTool = tReg.get("run_tirion_fix");
      assert.ok(tTool);
      const tOut = (await tTool.execute({
        taskJson: JSON.stringify({
          taskId: "t-omega-tirion",
          branchName: "night-shift/omega-tirion",
          idempotencyKey: "run-o:t-omega-tirion:open-pr",
          riskTier: "low",
          attempt: 1,
          maxAttempts: 3,
          acceptanceCriteria: "Fix",
          finding: {
            issueKey: "O2",
            file: "src/sample.ts",
            rule: "typescript:S1125",
            type: "CODE_SMELL",
            severity: "MINOR",
            message: "msg",
          },
        }),
        retryFeedback: "Retry once",
      })) as { taskId: string };
      assert.equal(tOut.taskId, "t-omega-tirion");
    } finally {
      restoreTirion();
      await fs.rm(tRoot, { recursive: true, force: true });
    }
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("orchestrator helpers create state, persist atomically, record checkpoints, and enforce timeouts", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "nc-orch-deep-"));
  try {
    const cfg = loadWorkerConfig({ runsDir: dir, verificationPath: "vortex" });
    const state = createFreshState(cfg);
    assert.equal(state.status, "running");
    assert.equal(state.metrics.verificationPath, "Sonar Vortex");

    const chk = recordCheckpoint(
      state,
      "t-1",
      "planner",
      "run:t-1:plan",
      false,
      "Planned task",
      "https://example.com/pr/1",
    );
    assert.equal(chk.stepIndex, 1);
    assert.equal(chk.externalRef, "https://example.com/pr/1");
    assert.equal(state.checkpoints.length, 1);

    const store = new CheckpointStore(path.join(dir, "checkpoint.json"));
    const runStatePath = path.join(dir, "run-state.json");
    await persist(store, runStatePath, state, cfg);
    const loaded = await store.load();
    assert.equal(loaded?.runId, state.runId);
    const liveRaw = await fs.readFile(runStatePath, "utf8");
    assert.ok(liveRaw.includes(state.runId));

    assert.equal(await withTimeout(Promise.resolve("ok"), 1000, "fast"), "ok");
    await assert.rejects(
      () => withTimeout(new Promise(() => {}), 25, "slow-op"),
      /slow-op timed out/i,
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
