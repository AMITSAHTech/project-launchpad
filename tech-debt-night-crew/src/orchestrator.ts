import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CheckpointStore, toLiveRunStatePayload, writeJsonAtomic } from "./lib/checkpoint.js";
import { loadWorkerConfig } from "./lib/config.js";
import { commitAndPushBranch, isGitRepository } from "./lib/git.js";
import { openPullRequest } from "./lib/github.js";
import { alreadyDone, idempotencyKey } from "./lib/idempotency.js";
import { NightShiftLogger } from "./lib/logger.js";
import { scoutRepository } from "./agents/scout.js";
import { planTasks } from "./agents/planner.js";
import { runTirionWorker } from "./agents/tirionWorker.js";
import { verify } from "./agents/verifier.js";
import { writeMorningReport } from "./agents/reporter.js";
import { buildNightCrewOmegaApp, describeOmegaCrew } from "./omegaRuntime.js";
import type {
  CheckpointRecord,
  PipelineStageId,
  RunState,
  WorkerConfig,
} from "./types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function createFreshState(config: WorkerConfig): RunState {
  const now = new Date().toISOString();
  return {
    runId: `run-${now.slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 6)}`,
    githubRepo: config.githubRepo,
    sonarProjectKey: config.sonarProjectKey,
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
      qualityGateBefore: "UNKNOWN",
      qualityGateAfter: "UNKNOWN",
      bugsBefore: 0,
      bugsAfter: 0,
      codeSmellsBefore: 0,
      codeSmellsAfter: 0,
      cognitiveComplexityHotspotsBefore: 0,
      cognitiveComplexityHotspotsAfter: 0,
      coveragePercentBefore: 0,
      coveragePercentAfter: 0,
      duplicatedLinesDensityBefore: 0,
      duplicatedLinesDensityAfter: 0,
      verificationPath:
        config.verificationPath === "vortex" ? "Sonar Vortex" : "SonarQube CLI / MCP (Free Tier)",
    },
    tokensUsed: 0,
    estimatedCostUsd: 0,
    budgetCapUsd: config.budgetCapUsd,
    targetHours: config.maxRunHours,
    crashCount: 0,
    duplicatePrsPrevented: 0,
    lastCheckpointAt: null,
  };
}

export async function persist(
  store: CheckpointStore,
  runStatePath: string,
  state: RunState,
  config: WorkerConfig,
): Promise<void> {
  state.heartbeatAt = new Date().toISOString();
  state.pid = process.pid;
  await store.save(state);
  await writeJsonAtomic(runStatePath, toLiveRunStatePayload(state, config.verificationPath));
}

export function recordCheckpoint(
  state: RunState,
  taskId: string,
  stageId: PipelineStageId,
  key: string,
  externalSideEffectDone: boolean,
  note: string,
  externalRef?: string,
): CheckpointRecord {
  state.stepIndex += 1;
  state.currentStepIndex = state.stepIndex;
  state.currentStage = stageId;
  const committedAt = new Date().toISOString();
  const checkpoint: CheckpointRecord = {
    id: `chk-${state.stepIndex}-${randomUUID().slice(0, 6)}`,
    runId: state.runId,
    taskId,
    stageId,
    stepIndex: state.stepIndex,
    idempotencyKey: key,
    externalSideEffectDone,
    ...(externalRef ? { externalRef } : {}),
    committedAt,
    note,
  };
  state.checkpoints.push(checkpoint);
  state.lastCheckpointAt = committedAt;
  return checkpoint;
}

export interface OrchestratorDeps {
  isGitRepository: typeof isGitRepository;
  scoutRepository: typeof scoutRepository;
  planTasks: typeof planTasks;
  runTirionWorker: typeof runTirionWorker;
  verify: typeof verify;
  commitAndPushBranch: typeof commitAndPushBranch;
  openPullRequest: typeof openPullRequest;
  writeMorningReport: typeof writeMorningReport;
  sleep: (ms: number) => Promise<void>;
  exit: (code: number) => never | void;
}

const defaultDeps: OrchestratorDeps = {
  isGitRepository,
  scoutRepository,
  planTasks,
  runTirionWorker,
  verify,
  commitAndPushBranch,
  openPullRequest,
  writeMorningReport,
  sleep,
  exit: (code) => process.exit(code),
};

export async function runOrchestrator(
  configOverride?: WorkerConfig,
  depsOverride?: Partial<OrchestratorDeps>,
): Promise<RunState> {
  const deps: OrchestratorDeps = { ...defaultDeps, ...depsOverride };
  const config = configOverride ?? loadWorkerConfig();
  const checkpointPath = path.join(config.runsDir, "checkpoint.json");
  const runStatePath = path.join(config.runsDir, "run-state.json");
  const logPath = path.join(config.runsDir, "night-shift.log");

  const store = new CheckpointStore(checkpointPath);
  const logger = new NightShiftLogger(logPath);
  const omegaApp = buildNightCrewOmegaApp(config);
  const crew = describeOmegaCrew(omegaApp);

  const existing = await store.load();
  const state = existing ?? createFreshState(config);

  if (existing) {
    const wasRunning = existing.status === "running";
    if (wasRunning) {
      state.crashCount += 1;
    }
    state.status = "running";
    state.stopRequested = false;
    const entry = await logger.append({
      runId: state.runId,
      agent: "Orchestrator",
      severity: wasRunning ? "RECOVERY" : "INFO",
      action: "resume",
      result: `Resumed from checkpoint step #${state.stepIndex} (stage=${state.currentStage}, prior_status=${existing.status}).`,
      recoveryEvent: wasRunning ? `Recovered after unexpected termination at ${new Date().toISOString()}` : undefined,
      humanIntervention: "none",
    });
    state.logs.push(entry);
  } else {
    const entry = await logger.append({
      runId: state.runId,
      agent: "Orchestrator",
      severity: "INFO",
      action: "start",
      result: `Omega multi-agent crew armed (${crew.agentIds.join(" -> ")}) for ${config.targetRepoPath}.`,
      verification: `budget_cap=$${config.budgetCapUsd.toFixed(2)} max_retries=${config.maxRetries}`,
      humanIntervention: "none",
    });
    state.logs.push(entry);
  }

  await persist(store, runStatePath, state, config);

  const requestStop = (signal: string) => {
    if (!state.stopRequested) {
      state.stopRequested = true;
      state.status = "paused";
      console.log(`[orchestrator] Received ${signal}; pausing cleanly after current operation.`);
    }
  };
  const onSigInt = () => requestStop("SIGINT");
  const onSigTerm = () => requestStop("SIGTERM");
  process.once("SIGINT", onSigInt);
  process.once("SIGTERM", onSigTerm);

  try {
  if (!(await deps.isGitRepository(config.targetRepoPath))) {
    const msg = `TARGET_REPO_PATH is not a git repository: ${config.targetRepoPath}. Initialize git and set base branch "${config.baseBranch}".`;
    const errLog = await logger.append({
      runId: state.runId,
      agent: "Orchestrator",
      severity: "ERROR",
      action: "preflight",
      result: msg,
      humanIntervention: "none",
    });
    state.logs.push(errLog);
    state.status = "paused";
    await persist(store, runStatePath, state, config);
    await deps.writeMorningReport(state, config.runsDir);
    deps.exit(1);
    return state;
  }

  const maxRunMs = config.maxRunHours * 60 * 60 * 1000;
  const maxTaskMs = config.maxTaskMinutes * 60 * 1000;
  const runStartMs = Date.parse(state.startedAt) || Date.now();

  while (Date.now() - runStartMs < maxRunMs && !state.stopRequested) {
    if (state.estimatedCostUsd >= config.budgetCapUsd) {
      const warnLog = await logger.append({
        runId: state.runId,
        agent: "Orchestrator",
        severity: "WARN",
        action: "budget-cap",
        result: `Spend ceiling reached ($${state.estimatedCostUsd.toFixed(2)} / $${config.budgetCapUsd.toFixed(2)}). Stopping cleanly.`,
        humanIntervention: "none",
      });
      state.logs.push(warnLog);
      state.status = "paused";
      break;
    }

    state.currentStage = "scout";
    await persist(store, runStatePath, state, config);

    let scoutResult;
    try {
      scoutResult = await withTimeout(deps.scoutRepository(config), 60_000, "SonarQube scout");
    } catch (err) {
      const errLog = await logger.append({
        runId: state.runId,
        agent: "Scout",
        severity: "ERROR",
        action: "discover",
        result: err instanceof Error ? err.message : String(err),
        humanIntervention: "none",
      });
      state.logs.push(errLog);
      await persist(store, runStatePath, state, config);
      await deps.sleep(Math.min(config.pollIntervalSeconds, 60) * 1000);
      continue;
    }

    if (state.metrics.qualityGateBefore === "UNKNOWN") {
      state.metrics.qualityGateBefore = scoutResult.gatePassing ? "OK" : "FAILED";
      state.metrics.bugsBefore = scoutResult.measures.bugsAfter ?? 0;
      state.metrics.codeSmellsBefore = scoutResult.measures.codeSmellsAfter ?? 0;
      state.metrics.cognitiveComplexityHotspotsBefore =
        scoutResult.measures.cognitiveComplexityHotspotsAfter ?? 0;
      state.metrics.coveragePercentBefore = scoutResult.measures.coveragePercentAfter ?? 0;
      state.metrics.duplicatedLinesDensityBefore =
        scoutResult.measures.duplicatedLinesDensityAfter ?? 0;
    }
    state.metrics = {
      ...state.metrics,
      ...scoutResult.measures,
      qualityGateAfter: scoutResult.gatePassing ? "OK" : "FAILED",
    };

    const scoutLog = await logger.append({
      runId: state.runId,
      agent: "Scout",
      severity: "INFO",
      action: "discover",
      result: `${scoutResult.findings.length} open findings; ${config.baseBranch} quality gate ${scoutResult.gatePassing ? "OK" : "FAILED"}.`,
      humanIntervention: "none",
    });
    state.logs.push(scoutLog);

    const handledKeys = new Set(state.completedSteps.map((s) => s.idempotencyKey));
    const plan = deps.planTasks(state.runId, scoutResult.findings, config.maxRetries, handledKeys);

    // Merge planner output without losing prior task outcomes
    const existingById = new Map(state.tasks.map((t) => [t.id, t]));
    for (const candidate of plan.taskRecords) {
      if (!existingById.has(candidate.id)) {
        state.tasks.push(candidate);
      }
    }

    const task = plan.selected;
    if (!task) {
      const idleLog = await logger.append({
        runId: state.runId,
        agent: "Planner",
        severity: "INFO",
        action: "plan",
        result: "No new eligible safe tasks found this cycle; sleeping before next poll.",
        humanIntervention: "none",
      });
      state.logs.push(idleLog);
      state.currentStage = "planner";
      await persist(store, runStatePath, state, config);
      await deps.sleep(config.pollIntervalSeconds * 1000);
      continue;
    }

    if (alreadyDone(state, task.idempotencyKey)) {
      state.duplicatePrsPrevented += 1;
      const dedupeLog = await logger.append({
        runId: state.runId,
        taskId: task.taskId,
        agent: "Planner",
        severity: "RECOVERY",
        action: "dedupe",
        result: `Skipped already-completed task (${task.idempotencyKey}) to prevent duplicate PR.`,
        humanIntervention: "none",
      });
      state.logs.push(dedupeLog);
      await persist(store, runStatePath, state, config);
      continue;
    }

    state.currentTaskId = task.taskId;
    const taskRecord = state.tasks.find((t) => t.id === task.taskId);
    if (taskRecord) taskRecord.outcome = "in_progress";

    recordCheckpoint(
      state,
      task.taskId,
      "planner",
      idempotencyKey(state.runId, task.taskId, "plan"),
      false,
      `Selected ${task.finding.rule} (${task.finding.file}) on ${task.branchName}`,
    );
    await persist(store, runStatePath, state, config);

    let attempt = 1;
    let feedback: string | undefined;
    let lastWorker = await withTimeout(
      deps.runTirionWorker({ ...task, attempt }, config, feedback),
      maxTaskMs,
      "Tirion worker",
    );
    state.tokensUsed += lastWorker.tokensUsed;
    state.estimatedCostUsd += lastWorker.estimatedCostUsd;
    if (taskRecord) {
      taskRecord.attemptCount = attempt;
      taskRecord.tokensUsed += lastWorker.tokensUsed;
      taskRecord.diffSummary = lastWorker.diffSummary;
      taskRecord.diffLines = lastWorker.diffLines;
    }

    recordCheckpoint(
      state,
      task.taskId,
      "tirion",
      idempotencyKey(state.runId, task.taskId, `tirion-a${attempt}`),
      lastWorker.filesChanged > 0,
      `Tirion exit=${lastWorker.exitCode}, files=${lastWorker.filesChanged} on ${task.branchName}`,
      task.branchName,
    );
    await persist(store, runStatePath, state, config);

    let verification = await withTimeout(
      deps.verify(lastWorker, config),
      maxTaskMs,
      "Quality gate verifier",
    );

    // SonarQube Cloud Free Tier blocks reading non-main branch data via REST (403);
    // if tests passed and Tirion edited files, push the isolated branch and verify via PR analysis.
    let prNumber: number | undefined;
    let prUrl: string | undefined;
    if (
      !verification.qualityGatePassed &&
      /non-main branch API reads|non main branches/i.test(verification.sonarAnalysisRef) &&
      verification.testsPassed &&
      lastWorker.filesChanged > 0
    ) {
      const gitPrePr = await deps.commitAndPushBranch(
        lastWorker.worktreePath,
        task.branchName,
        config.baseBranch,
        `fix(${task.finding.rule}): resolve ${task.finding.issueKey}`,
        task.finding.file,
      );
      if (gitPrePr.pushed) {
        const opened = await deps.openPullRequest(
          lastWorker.worktreePath,
          task.branchName,
          config.baseBranch,
          task,
          task.idempotencyKey,
          config.githubRepo || undefined,
        );
        prUrl = opened.prUrl;
        prNumber = opened.prNumber;
        if (opened.reusedExisting) state.duplicatePrsPrevented += 1;
        if (prNumber !== undefined) {
          verification = await withTimeout(
            deps.verify(lastWorker, config, prNumber),
            maxTaskMs,
            "Quality gate PR verifier",
          );
        }
      }
    }

    if (taskRecord && verification.sonarAnalysisUrl) {
      taskRecord.sonarAnalysisUrl = verification.sonarAnalysisUrl;
    }

    while (
      !(verification.testsPassed && verification.qualityGatePassed) &&
      attempt < config.maxRetries &&
      !state.stopRequested &&
      state.estimatedCostUsd < config.budgetCapUsd
    ) {
      attempt += 1;
      feedback = `testsPassed=${verification.testsPassed}, qualityGatePassed=${verification.qualityGatePassed}, analysis=${verification.sonarAnalysisRef}`;
      const retryLog = await logger.append({
        runId: state.runId,
        taskId: task.taskId,
        agent: "Verifier",
        severity: "WARN",
        action: "retry",
        result: `Verification failed; retrying attempt ${attempt}/${config.maxRetries}.`,
        verification: feedback.slice(0, 200),
        humanIntervention: "none",
      });
      state.logs.push(retryLog);

      lastWorker = await withTimeout(
        deps.runTirionWorker({ ...task, attempt }, config, feedback),
        maxTaskMs,
        "Tirion retry",
      );
      state.tokensUsed += lastWorker.tokensUsed;
      state.estimatedCostUsd += lastWorker.estimatedCostUsd;
      if (taskRecord) {
        taskRecord.attemptCount = attempt;
        taskRecord.tokensUsed += lastWorker.tokensUsed;
        taskRecord.diffSummary = lastWorker.diffSummary;
        taskRecord.diffLines = lastWorker.diffLines;
      }

      if (prNumber !== undefined && lastWorker.filesChanged > 0) {
        await deps.commitAndPushBranch(
          lastWorker.worktreePath,
          task.branchName,
          config.baseBranch,
          `fix(${task.finding.rule}): retry attempt ${attempt}`,
          task.finding.file,
        );
      }

      verification = await withTimeout(
        deps.verify(lastWorker, config, prNumber),
        maxTaskMs,
        "Verifier retry",
      );
      if (taskRecord && verification.sonarAnalysisUrl) {
        taskRecord.sonarAnalysisUrl = verification.sonarAnalysisUrl;
      }
      await persist(store, runStatePath, state, config);
    }

    const passed =
      verification.testsPassed && verification.qualityGatePassed && lastWorker.filesChanged > 0;
    let failureReason: string | undefined;

    if (passed) {
      const gitResult = await deps.commitAndPushBranch(
        lastWorker.worktreePath,
        task.branchName,
        config.baseBranch,
        `fix(${task.finding.rule}): resolve ${task.finding.issueKey}`,
        task.finding.file,
      );
      if (gitResult.pushed) {
        if (!prUrl) {
          const pr = await deps.openPullRequest(
            lastWorker.worktreePath,
            task.branchName,
            config.baseBranch,
            task,
            task.idempotencyKey,
            config.githubRepo || undefined,
          );
          prUrl = pr.prUrl;
          prNumber = pr.prNumber;
          if (pr.reusedExisting) {
            state.duplicatePrsPrevented += 1;
          }
        }
        state.completedSteps.push({
          stepId: `pr-${task.taskId}`,
          taskId: task.taskId,
          idempotencyKey: task.idempotencyKey,
          result: { prUrl, prNumber },
          completedAt: new Date().toISOString(),
        });
        if (taskRecord) {
          taskRecord.outcome = "pr_opened";
          taskRecord.prUrl = prUrl;
          if (prNumber !== undefined) taskRecord.prNumber = prNumber;
        }
        recordCheckpoint(
          state,
          task.taskId,
          "reporter",
          task.idempotencyKey,
          true,
          `Opened review-only PR ${prUrl}`,
          prUrl,
        );
      } else {
        failureReason = gitResult.error ?? "Branch could not be pushed to origin.";
        if (taskRecord) {
          taskRecord.outcome = "needs_human_review";
          taskRecord.failureReason = failureReason;
        }
      }
    } else {
      failureReason = `Verification did not pass after ${attempt}/${config.maxRetries} attempts (tests=${verification.testsPassed}, gate=${verification.qualityGatePassed}, filesChanged=${lastWorker.filesChanged}).`;
      if (taskRecord) {
        taskRecord.outcome = "needs_human_review";
        taskRecord.failureReason = failureReason;
        if (prUrl) taskRecord.prUrl = prUrl;
        if (prNumber !== undefined) taskRecord.prNumber = prNumber;
      }
      state.completedSteps.push({
        stepId: `escalated-${task.taskId}`,
        taskId: task.taskId,
        idempotencyKey: task.idempotencyKey,
        result: { escalated: true, failureReason },
        completedAt: new Date().toISOString(),
      });
      recordCheckpoint(
        state,
        task.taskId,
        "reporter",
        task.idempotencyKey,
        false,
        failureReason,
      );
    }

    state.outcomes.push({
      taskId: task.taskId,
      verification,
      ...(prUrl ? { prUrl } : {}),
      ...(prNumber !== undefined ? { prNumber } : {}),
      needsReview: !passed || !prUrl,
      ...(failureReason ? { failureReason } : {}),
    });

    const repLog = await logger.append({
      runId: state.runId,
      taskId: task.taskId,
      agent: "Reporter",
      severity: prUrl ? "INFO" : "WARN",
      action: prUrl ? "open-pr" : "escalate",
      result: prUrl ? `PR ready for review: ${prUrl}` : failureReason ?? "Needs human review.",
      verification: `tests=${verification.testsPassed} gate=${verification.qualityGatePassed}`,
      humanIntervention: "none",
    });
    state.logs.push(repLog);

    state.currentTaskId = null;
    await persist(store, runStatePath, state, config);
    await deps.writeMorningReport(state, config.runsDir);
  }

  if (!state.stopRequested && state.status === "running") {
    state.status = "completed";
  }
  const stopLog = await logger.append({
    runId: state.runId,
    agent: "Orchestrator",
    severity: "INFO",
    action: "stop",
    result: `Run finished with status=${state.status}.`,
    humanIntervention: "none",
  });
  state.logs.push(stopLog);
  await persist(store, runStatePath, state, config);
  await deps.writeMorningReport(state, config.runsDir);
  return state;
  } finally {
    process.removeListener("SIGINT", onSigInt);
    process.removeListener("SIGTERM", onSigTerm);
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runOrchestrator().catch((err) => {
    console.error("[orchestrator] Fatal error:", err);
    process.exit(1);
  });
}
