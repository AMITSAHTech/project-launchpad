export type AgentRole = "Orchestrator" | "Scout" | "Planner" | "Tirion" | "Verifier" | "Reporter";

export type PipelineStageId = "schedule" | "scout" | "planner" | "tirion" | "verifier" | "reporter";

export type StageStatus = "pending" | "active" | "completed" | "failed" | "crashed";

export type LogSeverity = "INFO" | "WARN" | "ERROR" | "RECOVERY";

export type TaskOutcome = "queued" | "in_progress" | "pr_opened" | "needs_human_review" | "skipped";

export type SonarSeverity = "BLOCKER" | "CRITICAL" | "MAJOR" | "MINOR";

export type RunStatus = "idle" | "running" | "paused" | "crashed" | "completed";

export type RunnerConnectionStatus = "connecting" | "connected" | "awaiting_run" | "unreachable";

export interface PipelineStageDefinition {
  id: PipelineStageId;
  title: string;
  agent: AgentRole;
  stepNumber: string;
  description: string;
}

export interface CheckpointRecord {
  id: string;
  runId: string;
  taskId: string;
  stageId: PipelineStageId;
  stepIndex: number;
  idempotencyKey: string;
  externalSideEffectDone: boolean;
  externalRef?: string;
  committedAt: string;
  note: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  runId: string;
  taskId: string;
  agent: AgentRole;
  severity: LogSeverity;
  message: string;
  metadata?: string;
}

export interface RemediationTask {
  id: string;
  sonarKey: string;
  rule: string;
  severity: SonarSeverity;
  type: "CODE_SMELL" | "BUG" | "FLAKY_TEST";
  filePath: string;
  line: number;
  title: string;
  blastRadius: "low" | "medium" | "blocked";
  skipReason?: string;
  branchName: string;
  idempotencyKey: string;
  attemptCount: number;
  maxAttempts: number;
  outcome: TaskOutcome;
  prNumber?: number;
  prUrl?: string;
  sonarAnalysisUrl?: string;
  diffSummary?: string;
  diffLines?: string[];
  failureReason?: string;
  tokensUsed: number;
}

export interface SonarMetricsSnapshot {
  qualityGateBefore: "FAILED" | "OK" | "UNKNOWN";
  qualityGateAfter: "FAILED" | "OK" | "UNKNOWN";
  bugsBefore: number;
  bugsAfter: number;
  codeSmellsBefore: number;
  codeSmellsAfter: number;
  cognitiveComplexityHotspotsBefore: number;
  cognitiveComplexityHotspotsAfter: number;
  coveragePercentBefore: number;
  coveragePercentAfter: number;
  duplicatedLinesDensityBefore: number;
  duplicatedLinesDensityAfter: number;
  verificationPath: string;
}

export interface RunnerConfig {
  runnerEndpoint: string;
  pollIntervalMs: number;
  githubRepo: string;
  sonarProjectKey: string;
  sonarOrg: string;
  verificationPath: "cli_mcp" | "vortex";
  budgetCapUsd: number;
  maxRetries: number;
}

export interface RunState {
  runId: string;
  githubRepo?: string;
  sonarProjectKey?: string;
  verificationPath?: string;
  pid?: number;
  heartbeatAt?: string;
  status: RunStatus;
  currentStage: PipelineStageId;
  currentTaskIndex: number;
  currentStepIndex: number;
  elapsedHours: number;
  targetHours: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  budgetCapUsd: number;
  crashCount: number;
  duplicatePrsPrevented: number;
  lastCheckpointAt: string | null;
  startedAt: string;
  tasks: RemediationTask[];
  checkpoints: CheckpointRecord[];
  logs: LogEntry[];
  metrics: SonarMetricsSnapshot;
}
