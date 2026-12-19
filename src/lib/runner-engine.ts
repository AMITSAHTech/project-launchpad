import { createInitialRunState, PIPELINE_STAGES } from "./mock-run-data";
import { parseCloudConfig, parseRunState } from "./schemas";
import type {
  CheckpointRecord,
  CloudConfig,
  LogEntry,
  PipelineStageId,
  RemediationTask,
  RunState,
} from "./types";

const STORAGE_KEY = "tdnc_mission_state_v1";
const CONFIG_STORAGE_KEY = "tdnc_cloud_config_v1";

const STAGE_ORDER: PipelineStageId[] = [
  "schedule",
  "scout",
  "planner",
  "tirion",
  "verifier",
  "reporter",
];

function nowIso(): string {
  return new Date().toISOString();
}

function makeLogId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function appendLog(logs: LogEntry[], entry: Omit<LogEntry, "id" | "timestamp">): LogEntry[] {
  return [
    ...logs,
    {
      ...entry,
      id: makeLogId("log"),
      timestamp: nowIso(),
    },
  ];
}

export function loadPersistedRunState(): RunState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseRunState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function persistRunState(state: RunState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browser environments.
  }
}

export function loadPersistedCloudConfig(): CloudConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return parseCloudConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function persistCloudConfig(config: CloudConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors.
  }
}

function findNextActionableTaskIndex(tasks: RemediationTask[], startIndex: number): number {
  for (let i = startIndex; i < tasks.length; i += 1) {
    const candidate = tasks[i];
    if (
      candidate &&
      candidate.outcome !== "skipped" &&
      candidate.outcome !== "pr_opened" &&
      candidate.outcome !== "needs_human_review"
    ) {
      return i;
    }
  }
  return -1;
}

function buildCheckpoint(
  state: RunState,
  task: RemediationTask,
  stageId: PipelineStageId,
  stepIndex: number,
  externalSideEffectDone: boolean,
  note: string,
  externalRef?: string,
): CheckpointRecord {
  const base: CheckpointRecord = {
    id: `chk-${state.runId}-${task.id}-${stageId}-${stepIndex}-${Date.now().toString(36)}`,
    runId: state.runId,
    taskId: task.id,
    stageId,
    stepIndex,
    idempotencyKey: `${task.idempotencyKey}:${stageId}`,
    externalSideEffectDone,
    committedAt: nowIso(),
    note,
  };
  if (externalRef !== undefined) {
    base.externalRef = externalRef;
  }
  return base;
}

function computeAfterMetrics(state: RunState, tasks: RemediationTask[]) {
  const prCount = tasks.filter((t) => t.outcome === "pr_opened").length;
  const bugsFixed = tasks.filter((t) => t.outcome === "pr_opened" && t.type === "BUG").length;
  const smellsFixed = tasks.filter(
    (t) => t.outcome === "pr_opened" && t.type === "CODE_SMELL",
  ).length;
  const complexityFixed = tasks.filter(
    (t) => t.outcome === "pr_opened" && t.rule === "typescript:S3776",
  ).length;

  return {
    ...state.metrics,
    qualityGateAfter: prCount >= 3 ? ("OK" as const) : ("FAILED" as const),
    bugsAfter: Math.max(0, state.metrics.bugsBefore - bugsFixed),
    codeSmellsAfter: Math.max(0, state.metrics.codeSmellsBefore - smellsFixed * 5),
    cognitiveComplexityHotspotsAfter: Math.max(
      0,
      state.metrics.cognitiveComplexityHotspotsBefore - complexityFixed * 2,
    ),
    coveragePercentAfter: Number((state.metrics.coveragePercentBefore + prCount * 2.1).toFixed(1)),
    duplicatedLinesDensityAfter: Number(
      Math.max(1.2, state.metrics.duplicatedLinesDensityBefore - prCount * 0.4).toFixed(1),
    ),
  };
}

interface StageContext {
  state: RunState;
  config: CloudConfig;
  tasks: RemediationTask[];
  task: RemediationTask;
  taskIndex: number;
  nextStepIndex: number;
  nextCost: number;
  logs: LogEntry[];
  checkpoints: CheckpointRecord[];
}

interface StageTransitionResult {
  logs: LogEntry[];
  checkpoints: CheckpointRecord[];
  nextStage: PipelineStageId;
  nextTaskIndex: number;
  completed?: boolean;
}

type StageHandler = (ctx: StageContext) => StageTransitionResult;

function handleScheduleStage(ctx: StageContext): StageTransitionResult {
  const { state, task, taskIndex, nextStepIndex, nextCost, logs, checkpoints } = ctx;
  const nextLogs = appendLog(logs, {
    runId: state.runId,
    taskId: task.id,
    agent: "Orchestrator",
    severity: "INFO",
    message: `Dispatched cycle for ${task.id} (${task.rule}). Spend $${nextCost.toFixed(2)} / $${state.budgetCapUsd.toFixed(2)}.`,
    metadata: `step=${nextStepIndex} | idempotency=${task.idempotencyKey}`,
  });
  const chk = buildCheckpoint(
    state,
    task,
    "schedule",
    nextStepIndex,
    false,
    `Cycle armed for ${task.id}`,
  );
  return {
    logs: nextLogs,
    checkpoints: [...checkpoints, chk],
    nextStage: "scout",
    nextTaskIndex: taskIndex,
  };
}

function handleScoutStage(ctx: StageContext): StageTransitionResult {
  const { state, config, task, taskIndex, nextStepIndex, logs, checkpoints } = ctx;
  const nextLogs = appendLog(logs, {
    runId: state.runId,
    taskId: task.id,
    agent: "Scout",
    severity: "INFO",
    message: `SonarQube finding confirmed: ${task.rule} (${task.severity}) at ${task.filePath}:${task.line}.`,
    metadata: `sonarKey=${task.sonarKey} | path=${config.verificationPath}`,
  });
  const chk = buildCheckpoint(
    state,
    task,
    "scout",
    nextStepIndex,
    false,
    `Scouted ${task.sonarKey} at ${task.filePath}:${task.line}`,
  );
  return {
    logs: nextLogs,
    checkpoints: [...checkpoints, chk],
    nextStage: "planner",
    nextTaskIndex: taskIndex,
  };
}

function handlePlannerStage(ctx: StageContext): StageTransitionResult {
  const { state, tasks, task, taskIndex, nextStepIndex, logs, checkpoints } = ctx;
  const blockedTask = tasks.find((t) => t.blastRadius === "blocked" && t.outcome === "skipped");
  const policyNote = blockedTask
    ? `Protected auth module (${blockedTask.filePath}) remains excluded by safety policy.`
    : "Single-file blast radius confirmed.";
  const nextLogs = appendLog(logs, {
    runId: state.runId,
    taskId: task.id,
    agent: "Planner",
    severity: "INFO",
    message: `Selected ${task.filePath} (blast=${task.blastRadius}). ${policyNote}`,
    metadata: `branch=${task.branchName}`,
  });
  const chk = buildCheckpoint(
    state,
    task,
    "planner",
    nextStepIndex,
    false,
    `Approved branch ${task.branchName}`,
  );
  return {
    logs: nextLogs,
    checkpoints: [...checkpoints, chk],
    nextStage: "tirion",
    nextTaskIndex: taskIndex,
  };
}

function handleTirionStage(ctx: StageContext): StageTransitionResult {
  const { state, task, taskIndex, nextStepIndex, logs, checkpoints } = ctx;
  task.attemptCount += 1;
  const nextLogs = appendLog(logs, {
    runId: state.runId,
    taskId: task.id,
    agent: "Tirion",
    severity: "INFO",
    message: `Executed headless \`tirion --prompt\` on ${task.branchName} (attempt ${task.attemptCount}/${task.maxAttempts}).`,
    metadata: task.diffSummary ?? "Single-file patch generated in isolated worktree.",
  });
  const chk = buildCheckpoint(
    state,
    task,
    "tirion",
    nextStepIndex,
    true,
    `Committed patch on ${task.branchName} (attempt ${task.attemptCount})`,
    task.branchName,
  );
  return {
    logs: nextLogs,
    checkpoints: [...checkpoints, chk],
    nextStage: "verifier",
    nextTaskIndex: taskIndex,
  };
}

function handleVerifierStage(ctx: StageContext): StageTransitionResult {
  const { state, config, task, taskIndex, nextStepIndex, logs, checkpoints } = ctx;

  if (task.willFailGate && task.attemptCount < task.maxAttempts) {
    const nextLogs = appendLog(logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Verifier",
      severity: "WARN",
      message: `Test suite failed for ${task.branchName} on attempt ${task.attemptCount}/${task.maxAttempts}. Routing findings back to Tirion.`,
      metadata: "gate=FAILED | bounded_retry=true",
    });
    const chk = buildCheckpoint(
      state,
      task,
      "verifier",
      nextStepIndex,
      false,
      `Attempt ${task.attemptCount} failed verification; retrying via Tirion`,
    );
    return {
      logs: nextLogs,
      checkpoints: [...checkpoints, chk],
      nextStage: "tirion",
      nextTaskIndex: taskIndex,
    };
  }

  if (task.willFailGate && task.attemptCount >= task.maxAttempts) {
    const nextLogs = appendLog(logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Verifier",
      severity: "ERROR",
      message: `Verification failed on final attempt (${task.attemptCount}/${task.maxAttempts}) for ${task.branchName}. Blocking PR creation.`,
      metadata: "gate=FAILED | action=escalate_human_review",
    });
    const chk = buildCheckpoint(
      state,
      task,
      "verifier",
      nextStepIndex,
      false,
      `Retry budget exhausted (${task.attemptCount}/${task.maxAttempts}); escalating`,
    );
    return {
      logs: nextLogs,
      checkpoints: [...checkpoints, chk],
      nextStage: "reporter",
      nextTaskIndex: taskIndex,
    };
  }

  const analysisUrl = `https://sonarcloud.io/project/overview?id=${encodeURIComponent(config.sonarProjectKey)}&branch=${encodeURIComponent(task.branchName)}`;
  task.sonarAnalysisUrl = analysisUrl;
  const nextLogs = appendLog(logs, {
    runId: state.runId,
    taskId: task.id,
    agent: "Verifier",
    severity: "INFO",
    message: `Tests passed & SonarQube Quality Gate returned OK for ${task.branchName}.`,
    metadata: `gate=OK | analysis=${analysisUrl}`,
  });
  const chk = buildCheckpoint(
    state,
    task,
    "verifier",
    nextStepIndex,
    false,
    `Quality Gate OK for ${task.branchName}`,
    analysisUrl,
  );
  return {
    logs: nextLogs,
    checkpoints: [...checkpoints, chk],
    nextStage: "reporter",
    nextTaskIndex: taskIndex,
  };
}

function handleReporterStage(ctx: StageContext): StageTransitionResult {
  const { state, config, tasks, task, taskIndex, nextStepIndex } = ctx;
  let logs = ctx.logs;
  let checkpoints = ctx.checkpoints;

  const existingPrCheckpoint = checkpoints.find(
    (c) => c.taskId === task.id && c.stageId === "reporter" && c.externalSideEffectDone,
  );

  if (task.willFailGate) {
    task.outcome = "needs_human_review";
    logs = appendLog(logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Reporter",
      severity: "WARN",
      message: `Escalated ${task.id} (${task.filePath}) to Needs Human Review queue; main branch untouched.`,
      ...(task.failureReason ? { metadata: task.failureReason } : {}),
    });
    const chk = buildCheckpoint(
      state,
      task,
      "reporter",
      nextStepIndex,
      true,
      `Escalated ${task.id} to Needs Human Review`,
    );
    checkpoints = [...checkpoints, chk];
  } else if (existingPrCheckpoint) {
    logs = appendLog(logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Reporter",
      severity: "RECOVERY",
      message: `Idempotency hit for ${task.idempotencyKey}: PR already recorded (${existingPrCheckpoint.externalRef ?? "verified"}). Skipped duplicate write.`,
    });
  } else {
    const prNum = 100 + taskIndex + 1;
    const prUrl = `https://github.com/${config.githubRepo}/pull/${prNum}`;
    task.outcome = "pr_opened";
    task.prNumber = prNum;
    task.prUrl = prUrl;
    logs = appendLog(logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Reporter",
      severity: "INFO",
      message: `Opened reviewable PR #${prNum} for ${task.filePath} (never auto-merged).`,
      metadata: `idempotency=${task.idempotencyKey} | url=${prUrl}`,
    });
    const chk = buildCheckpoint(
      state,
      task,
      "reporter",
      nextStepIndex,
      true,
      `Opened PR #${prNum} (${task.idempotencyKey})`,
      prUrl,
    );
    checkpoints = [...checkpoints, chk];
  }

  const nextActionable = findNextActionableTaskIndex(tasks, taskIndex + 1);
  if (nextActionable === -1) {
    logs = appendLog(logs, {
      runId: state.runId,
      taskId: "system",
      agent: "Reporter",
      severity: "INFO",
      message: `All candidate tasks processed. Morning Report compiled (${tasks.filter((t) => t.outcome === "pr_opened").length} PRs opened, ${tasks.filter((t) => t.outcome === "needs_human_review").length} escalated, ${tasks.filter((t) => t.outcome === "skipped").length} skipped by policy).`,
    });
    return {
      logs,
      checkpoints,
      nextStage: "reporter",
      nextTaskIndex: taskIndex,
      completed: true,
    };
  }

  return {
    logs,
    checkpoints,
    nextStage: "schedule",
    nextTaskIndex: nextActionable,
  };
}

const STAGE_HANDLERS: Record<PipelineStageId, StageHandler> = {
  schedule: handleScheduleStage,
  scout: handleScoutStage,
  planner: handlePlannerStage,
  tirion: handleTirionStage,
  verifier: handleVerifierStage,
  reporter: handleReporterStage,
};

/**
 * Advances the night-shift state machine by exactly one deterministic step,
 * enforcing the spend cap and writing an atomic checkpoint + ISO-8601 log entry.
 */
export function advanceRunnerStep(state: RunState, config: CloudConfig): RunState {
  if (state.status === "crashed" || state.status === "completed") {
    return state;
  }

  const tasks = state.tasks.map((t) => ({ ...t }));
  const taskIndex = findNextActionableTaskIndex(tasks, state.currentTaskIndex);

  if (taskIndex === -1) {
    const finalLogs = appendLog(state.logs, {
      runId: state.runId,
      taskId: "system",
      agent: "Reporter",
      severity: "INFO",
      message: `Overnight shift ${state.runId} finished cleanly. Morning report generated with ${tasks.filter((t) => t.outcome === "pr_opened").length} PR(s) and ${tasks.filter((t) => t.outcome === "needs_human_review").length} escalation(s).`,
      metadata: `duration=${state.simulatedHoursElapsed.toFixed(1)}h | cost=$${state.estimatedCostUsd.toFixed(2)}`,
    });
    return {
      ...state,
      status: "completed",
      currentStage: "reporter",
      tasks,
      logs: finalLogs,
      metrics: computeAfterMetrics(state, tasks),
    };
  }

  const task = tasks[taskIndex];
  if (!task) return state;

  const stageIdx = STAGE_ORDER.indexOf(state.currentStage);
  const activeStage = STAGE_ORDER[stageIdx] ?? "schedule";
  const stageDef = PIPELINE_STAGES.find((s) => s.id === activeStage) ?? PIPELINE_STAGES[0];
  if (!stageDef) return state;

  const nextStepIndex = state.currentStepIndex + 1;
  const addedHours = activeStage === "tirion" ? 0.55 : activeStage === "verifier" ? 0.45 : 0.25;
  const nextHours = Number(
    Math.min(state.targetHours + 0.4, state.simulatedHoursElapsed + addedHours).toFixed(2),
  );
  const stepTokens = activeStage === "tirion" ? 14200 : activeStage === "verifier" ? 6400 : 2800;
  const nextTokens = state.tokensUsed + stepTokens;
  const nextCost = Number((state.estimatedCostUsd + (stepTokens / 1000) * 0.011).toFixed(3));

  if (nextCost > state.budgetCapUsd) {
    const budgetLogs = appendLog(state.logs, {
      runId: state.runId,
      taskId: task.id,
      agent: "Orchestrator",
      severity: "WARN",
      message: `Spend ceiling ($${state.budgetCapUsd.toFixed(2)}) reached; halting cycle safely without further model calls.`,
      metadata: `spent=$${state.estimatedCostUsd.toFixed(2)} | projected=$${nextCost.toFixed(2)}`,
    });
    return {
      ...state,
      status: "paused",
      logs: budgetLogs,
    };
  }

  task.outcome = "in_progress";
  task.tokensUsed += stepTokens;

  const result = STAGE_HANDLERS[activeStage]({
    state,
    config,
    tasks,
    task,
    taskIndex,
    nextStepIndex,
    nextCost,
    logs: state.logs,
    checkpoints: state.checkpoints,
  });

  return {
    ...state,
    status: result.completed ? "completed" : "running",
    currentStage: result.nextStage,
    currentTaskIndex: result.nextTaskIndex,
    currentStepIndex: nextStepIndex,
    simulatedHoursElapsed: result.completed ? Math.max(state.targetHours, nextHours) : nextHours,
    tokensUsed: nextTokens,
    estimatedCostUsd: nextCost,
    lastCheckpointAt: nowIso(),
    tasks,
    checkpoints: result.checkpoints,
    logs: result.logs,
    metrics: computeAfterMetrics(state, tasks),
  };
}

/**
 * Simulates sudden SIGKILL process termination mid-remediation ("Pull the Plug").
 * Preserves all durable checkpoints so recovery can resume with zero duplicate PRs.
 */
export function triggerPullThePlugCrash(state: RunState): RunState {
  const currentTask = state.tasks[state.currentTaskIndex];
  const taskId = currentTask?.id ?? "system";
  const lastCheckpoint = state.checkpoints.at(-1);

  const logs = appendLog(state.logs, {
    runId: state.runId,
    taskId,
    agent: "Orchestrator",
    severity: "ERROR",
    message: `SIGKILL RECEIVED (Pull-the-Plug): Worker terminated abruptly during stage "${state.currentStage}" on ${taskId}.`,
    metadata: lastCheckpoint
      ? `last_durable_checkpoint=${lastCheckpoint.id} | step=${lastCheckpoint.stepIndex}`
      : "last_durable_checkpoint=none (pre-step-1)",
  });

  return {
    ...state,
    status: "crashed",
    crashCount: state.crashCount + 1,
    logs,
  };
}

/**
 * Reloads the latest durable checkpoint, verifies idempotency keys against external
 * state, and resumes execution without re-running completed external side effects.
 */
export function resumeFromCheckpoint(state: RunState): RunState {
  if (state.status !== "crashed") {
    return state;
  }

  const lastCheckpoint = state.checkpoints.at(-1);
  const currentTask = state.tasks[state.currentTaskIndex];
  const taskId = currentTask?.id ?? "system";

  let preventedDuplicates = state.duplicatePrsPrevented;
  let resumeMessage = `Crash recovery initialized: reloaded durable store at step ${state.currentStepIndex}, stage "${state.currentStage}".`;

  if (lastCheckpoint) {
    if (lastCheckpoint.externalSideEffectDone) {
      preventedDuplicates += 1;
      resumeMessage = `Idempotency verified for ${lastCheckpoint.idempotencyKey} (${lastCheckpoint.externalRef ?? "external ref intact"}). Resuming from stage "${state.currentStage}" without duplicating branch/PR.`;
    } else {
      resumeMessage = `Restored checkpoint ${lastCheckpoint.id} (step ${lastCheckpoint.stepIndex}, stage "${lastCheckpoint.stageId}"). Continuing cleanly at stage "${state.currentStage}".`;
    }
  }

  const logs = appendLog(state.logs, {
    runId: state.runId,
    taskId,
    agent: "Orchestrator",
    severity: "RECOVERY",
    message: resumeMessage,
    metadata: `crash_count=${state.crashCount} | duplicates_prevented=${preventedDuplicates}`,
  });

  return {
    ...state,
    status: "running",
    duplicatePrsPrevented: preventedDuplicates,
    logs,
  };
}

export function resetRunState(config: CloudConfig): RunState {
  return createInitialRunState(config);
}

export function buildRunSummaryJson(state: RunState, config: CloudConfig): string {
  const summary = {
    run_id: state.runId,
    mode: config.mode,
    repository: config.githubRepo,
    sonar_project: config.sonarProjectKey,
    verification_path: state.metrics.verificationPath,
    status: state.status,
    started_at: state.startedAt,
    last_checkpoint_at: state.lastCheckpointAt,
    simulated_duration_hours: state.simulatedHoursElapsed,
    crash_recoveries: state.crashCount,
    duplicate_prs_prevented: state.duplicatePrsPrevented,
    tokens_used: state.tokensUsed,
    estimated_cost_usd: state.estimatedCostUsd,
    budget_cap_usd: state.budgetCapUsd,
    quality_gate: {
      before: state.metrics.qualityGateBefore,
      after: state.metrics.qualityGateAfter,
      bugs_before: state.metrics.bugsBefore,
      bugs_after: state.metrics.bugsAfter,
      code_smells_before: state.metrics.codeSmellsBefore,
      code_smells_after: state.metrics.codeSmellsAfter,
    },
    outcomes: {
      prs_opened: state.tasks.filter((t) => t.outcome === "pr_opened"),
      needs_human_review: state.tasks.filter((t) => t.outcome === "needs_human_review"),
      skipped_by_guardrail: state.tasks.filter((t) => t.outcome === "skipped"),
    },
    checkpoints: state.checkpoints,
  };
  return JSON.stringify(summary, null, 2);
}

export function buildNightShiftLogText(state: RunState): string {
  return state.logs
    .map((entry) => {
      const meta = entry.metadata ? ` | ${entry.metadata}` : "";
      return `[${entry.timestamp}] [${entry.severity}] [${entry.agent}] [${entry.runId}/${entry.taskId}] ${entry.message}${meta}`;
    })
    .join("\n");
}
