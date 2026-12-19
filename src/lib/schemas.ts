import { z } from "zod";

import type { CloudConfig, RunState } from "./types";

export const AgentRoleSchema = z.enum([
  "Orchestrator",
  "Scout",
  "Planner",
  "Tirion",
  "Verifier",
  "Reporter",
]);

export const PipelineStageIdSchema = z.enum([
  "schedule",
  "scout",
  "planner",
  "tirion",
  "verifier",
  "reporter",
]);

export const LogSeveritySchema = z.enum(["INFO", "WARN", "ERROR", "RECOVERY"]);

export const TaskOutcomeSchema = z.enum([
  "queued",
  "in_progress",
  "pr_opened",
  "needs_human_review",
  "skipped",
]);

export const SonarSeveritySchema = z.enum(["BLOCKER", "CRITICAL", "MAJOR", "MINOR"]);

export const RunStatusSchema = z.enum(["idle", "running", "paused", "crashed", "completed"]);

export const CheckpointRecordSchema = z.object({
  id: z.string().min(1),
  runId: z.string().min(1),
  taskId: z.string().min(1),
  stageId: PipelineStageIdSchema,
  stepIndex: z.number().int().nonnegative(),
  idempotencyKey: z.string().min(1),
  externalSideEffectDone: z.boolean(),
  externalRef: z.string().optional(),
  committedAt: z.string().min(1),
  note: z.string(),
});

export const LogEntrySchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().min(1),
  runId: z.string().min(1),
  taskId: z.string().min(1),
  agent: AgentRoleSchema,
  severity: LogSeveritySchema,
  message: z.string(),
  metadata: z.string().optional(),
});

export const RemediationTaskSchema = z.object({
  id: z.string().min(1),
  sonarKey: z.string().min(1),
  rule: z.string().min(1),
  severity: SonarSeveritySchema,
  type: z.enum(["CODE_SMELL", "BUG", "FLAKY_TEST"]),
  filePath: z.string().min(1),
  line: z.number().int().positive(),
  title: z.string().min(1),
  blastRadius: z.enum(["low", "medium", "blocked"]),
  skipReason: z.string().optional(),
  branchName: z.string().min(1),
  idempotencyKey: z.string().min(1),
  attemptCount: z.number().int().nonnegative(),
  maxAttempts: z.number().int().min(1).max(5),
  willFailGate: z.boolean().optional(),
  outcome: TaskOutcomeSchema,
  prNumber: z.number().int().positive().optional(),
  prUrl: z.string().optional(),
  sonarAnalysisUrl: z.string().optional(),
  diffSummary: z.string().optional(),
  diffLines: z.array(z.string()).optional(),
  failureReason: z.string().optional(),
  tokensUsed: z.number().nonnegative(),
});

export const SonarMetricsSnapshotSchema = z.object({
  qualityGateBefore: z.enum(["FAILED", "OK"]),
  qualityGateAfter: z.enum(["OK", "FAILED"]),
  bugsBefore: z.number().nonnegative(),
  bugsAfter: z.number().nonnegative(),
  codeSmellsBefore: z.number().nonnegative(),
  codeSmellsAfter: z.number().nonnegative(),
  cognitiveComplexityHotspotsBefore: z.number().nonnegative(),
  cognitiveComplexityHotspotsAfter: z.number().nonnegative(),
  coveragePercentBefore: z.number().min(0).max(100),
  coveragePercentAfter: z.number().min(0).max(100),
  duplicatedLinesDensityBefore: z.number().min(0).max(100),
  duplicatedLinesDensityAfter: z.number().min(0).max(100),
  verificationPath: z.enum(["SonarQube CLI / MCP (Free Tier)", "Sonar Vortex"]),
});

export const CloudConfigSchema = z.object({
  mode: z.enum(["simulation", "live"]),
  githubRepo: z.string().includes("/"),
  sonarProjectKey: z.string().min(1),
  sonarOrg: z.string().min(1),
  verificationPath: z.enum(["cli_mcp", "vortex"]),
  runnerEndpoint: z.string().min(1),
  budgetCapUsd: z.number().positive(),
  maxRetries: z.number().int().min(1).max(3),
  githubTokenConfigured: z.boolean(),
  sonarTokenConfigured: z.boolean(),
});

export const RunStateSchema = z.object({
  runId: z.string().min(1),
  status: RunStatusSchema,
  currentStage: PipelineStageIdSchema,
  currentTaskIndex: z.number().int().nonnegative(),
  currentStepIndex: z.number().int().nonnegative(),
  simulatedHoursElapsed: z.number().nonnegative(),
  targetHours: z.number().positive(),
  tokensUsed: z.number().nonnegative(),
  estimatedCostUsd: z.number().nonnegative(),
  budgetCapUsd: z.number().positive(),
  crashCount: z.number().int().nonnegative(),
  duplicatePrsPrevented: z.number().int().nonnegative(),
  lastCheckpointAt: z.string().nullable(),
  startedAt: z.string().min(1),
  tasks: z.array(RemediationTaskSchema),
  checkpoints: z.array(CheckpointRecordSchema),
  logs: z.array(LogEntrySchema),
  metrics: SonarMetricsSnapshotSchema,
});

export function parseRunState(payload: unknown): RunState | null {
  const result = RunStateSchema.safeParse(payload);
  return result.success ? (result.data as RunState) : null;
}

export function parseCloudConfig(payload: unknown): CloudConfig | null {
  const result = CloudConfigSchema.safeParse(payload);
  return result.success ? (result.data as CloudConfig) : null;
}
