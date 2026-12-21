export type AgentRole = "Orchestrator" | "Scout" | "Planner" | "Tirion" | "Verifier" | "Reporter";

export type PipelineStageId = "schedule" | "scout" | "planner" | "tirion" | "verifier" | "reporter";

export type LogSeverity = "INFO" | "WARN" | "ERROR" | "RECOVERY";

export type TaskOutcome = "queued" | "in_progress" | "pr_opened" | "needs_human_review" | "skipped";

export type SonarSeverity = "BLOCKER" | "CRITICAL" | "MAJOR" | "MINOR";

export type RunStatus = "idle" | "running" | "paused" | "crashed" | "completed";

export type RiskTier = "low" | "medium" | "high";

export interface ScoutFinding {
  issueKey: string;
  file: string;
  line?: number;
  rule: string;
  type?: "CODE_SMELL" | "BUG" | "FLAKY_TEST";
  severity: string;
  message: string;
}

export interface PlannedTask {
  taskId: string;
  finding: ScoutFinding;
  acceptanceCriteria: string;
  riskTier: RiskTier;
  attempt: number;
  branchName: string;
  idempotencyKey: string;
}

export interface WorkerResult {
  taskId: string;
  branch: string;
  worktreePath: string;
  sessionId: string;
  diffSummary: string;
  diffLines: string[];
  filesChanged: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  exitCode: number;
  retryable: boolean;
}

export interface VerificationResult {
  taskId: string;
  testsPassed: boolean;
  testOutputPath: string;
  sonarAnalysisRef: string;
  sonarAnalysisUrl?: string;
  qualityGatePassed: boolean;
  newIssues: ScoutFinding[];
}

export interface CompletedStep {
  stepId: string;
  taskId: string;
  idempotencyKey: string;
  result: unknown;
  completedAt: string;
}

export interface PersistedTaskRecord {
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

export interface TaskOutcomeRecord {
  taskId: string;
  verification: VerificationResult;
  prUrl?: string;
  prNumber?: number;
  needsReview: boolean;
  failureReason?: string;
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

export interface DashboardLogEntry {
  id: string;
  timestamp: string;
  runId: string;
  taskId: string;
  agent: AgentRole;
  severity: LogSeverity;
  message: string;
  metadata?: string;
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

export interface RunState {
  runId: string;
  githubRepo: string;
  sonarProjectKey: string;
  startedAt: string;
  heartbeatAt: string;
  pid: number;
  status: RunStatus;
  currentStage: PipelineStageId;
  currentTaskId: string | null;
  currentStepIndex: number;
  stepIndex: number;
  stopRequested: boolean;
  completedSteps: CompletedStep[];
  outcomes: TaskOutcomeRecord[];
  tasks: PersistedTaskRecord[];
  checkpoints: CheckpointRecord[];
  logs: DashboardLogEntry[];
  metrics: SonarMetricsSnapshot;
  tokensUsed: number;
  estimatedCostUsd: number;
  budgetCapUsd: number;
  targetHours: number;
  crashCount: number;
  duplicatePrsPrevented: number;
  lastCheckpointAt: string | null;
}

export interface LiveRunStatePayload {
  runId: string;
  githubRepo: string;
  sonarProjectKey: string;
  verificationPath: string;
  pid: number;
  heartbeatAt: string;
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
  tasks: PersistedTaskRecord[];
  checkpoints: CheckpointRecord[];
  logs: DashboardLogEntry[];
  metrics: SonarMetricsSnapshot;
}

export interface WorkerConfig {
  targetRepoPath: string;
  worktreesDir: string;
  runsDir: string;
  baseBranch: string;
  githubRepo: string;
  sonarUrl: string;
  sonarToken: string;
  sonarProjectKey: string;
  sonarOrg: string;
  sonarScannerCmd: string;
  verificationPath: "cli_mcp" | "vortex";
  testCommand: string[];
  maxRunHours: number;
  maxRetries: number;
  maxTaskMinutes: number;
  pollIntervalSeconds: number;
  budgetCapUsd: number;
  tirionMaxModelRequests: number;
  tirionTimeoutSeconds: number;
  tirionProviderProfile: string;
  tirionModel: string;
  omegaModel: string;
  statusServerPort: number;
  allowedOrigins: string[];
}
