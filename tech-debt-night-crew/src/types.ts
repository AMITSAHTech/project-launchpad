// Shared types for the Tech Debt Night Crew agent pipeline.
// See SRS section 3 (FR-1..FR-14) for what each type backs, and section 6
// for how the pieces fit together.

export type RiskTier = "low" | "medium" | "high";

export interface ScoutFinding {
  issueKey: string;
  file: string;
  rule: string;
  severity: string;
  message: string;
}

export interface PlannedTask {
  taskId: string;
  finding: ScoutFinding;
  acceptanceCriteria: string;
  riskTier: RiskTier;
  attempt: number;
}

export interface WorkerResult {
  taskId: string;
  branch: string;
  diffSummary: string;
  exitCode: number;
}

export interface VerificationResult {
  taskId: string;
  testsPassed: boolean;
  testOutputPath: string;
  sonarAnalysisRef: string;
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

export interface RunState {
  runId: string;
  startedAt: string;
  currentStep: string | null;
  completedSteps: CompletedStep[];
  stopRequested: boolean;
}
