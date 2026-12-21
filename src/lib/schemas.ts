import { z } from "zod";

import type { RunState, RunnerConfig } from "@/lib/types";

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

export const GateVerdictSchema = z.enum(["FAILED", "OK", "UNKNOWN"]);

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

const HttpUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  }, "URL must use http:// or https://");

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
  maxAttempts: z.number().int().positive(),
  outcome: TaskOutcomeSchema,
  prNumber: z.number().int().positive().optional(),
  prUrl: HttpUrlSchema.optional(),
  sonarAnalysisUrl: HttpUrlSchema.optional(),
  diffSummary: z.string().optional(),
  diffLines: z.array(z.string()).optional(),
  failureReason: z.string().optional(),
  tokensUsed: z.number().nonnegative(),
});

export const SonarMetricsSnapshotSchema = z.object({
  qualityGateBefore: GateVerdictSchema,
  qualityGateAfter: GateVerdictSchema,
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
  verificationPath: z.string().min(1),
});

export const RunnerConfigSchema = z.object({
  runnerEndpoint: z
    .string()
    .url()
    .refine((value) => value.startsWith("http://") || value.startsWith("https://"), {
      message: "Endpoint must use http:// or https://",
    }),
  pollIntervalMs: z.number().int().min(1000).max(60000),
  githubRepo: z.string(),
  sonarProjectKey: z.string(),
  sonarOrg: z.string(),
  verificationPath: z.enum(["cli_mcp", "vortex"]),
  budgetCapUsd: z.number().positive(),
  maxRetries: z.number().int().min(1).max(5),
});

export const RunStateSchema = z.object({
  runId: z.string().min(1),
  githubRepo: z.string().optional(),
  sonarProjectKey: z.string().optional(),
  verificationPath: z.string().optional(),
  pid: z.number().int().positive().optional(),
  heartbeatAt: z.string().optional(),
  status: RunStatusSchema,
  currentStage: PipelineStageIdSchema,
  currentTaskIndex: z.number().int().nonnegative(),
  currentStepIndex: z.number().int().nonnegative(),
  elapsedHours: z.number().nonnegative(),
  targetHours: z.number().positive(),
  tokensUsed: z.number().nonnegative(),
  estimatedCostUsd: z.number().nonnegative(),
  budgetCapUsd: z.number().positive(),
  crashCount: z.number().int().nonnegative(),
  duplicatePrsPrevented: z.number().int().nonnegative(),
  lastCheckpointAt: z.string().nullable(),
  startedAt: z.string(),
  tasks: z.array(RemediationTaskSchema),
  checkpoints: z.array(CheckpointRecordSchema),
  logs: z.array(LogEntrySchema),
  metrics: SonarMetricsSnapshotSchema,
});

export function parseRunState(payload: unknown): RunState | null {
  const result = RunStateSchema.safeParse(payload);
  return result.success ? (result.data as RunState) : null;
}

export function parseRunnerConfig(payload: unknown): RunnerConfig | null {
  const result = RunnerConfigSchema.safeParse(payload);
  return result.success ? (result.data as RunnerConfig) : null;
}
