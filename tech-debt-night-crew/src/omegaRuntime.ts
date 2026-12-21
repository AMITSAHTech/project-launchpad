import { agent, createOmega, tool, type OmegaApp } from "@future-agi/omega-core";
import { scoutRepository } from "./agents/scout.js";
import { planTasks } from "./agents/planner.js";
import { runTirionWorker } from "./agents/tirionWorker.js";
import { verify } from "./agents/verifier.js";
import { writeMorningReport } from "./agents/reporter.js";
import type { PlannedTask, RunState, WorkerConfig, WorkerResult } from "./types.js";

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`Expected string for tool parameter "${field}".`);
  }
  return value;
}

/**
 * Wires the five Tech Debt Night Crew roles into a real `@future-agi/omega-core`
 * application (`createOmega`, `agent`, `tool`) so Omega owns the multi-agent
 * registry, handoffs, tool contracts, and runtime governance.
 */
export function buildNightCrewOmegaApp(config: WorkerConfig): OmegaApp {
  const modelId = config.omegaModel || "echo";

  const scoutTool = tool({
    name: "scout_sonarqube",
    description: "Read-only discovery of open SonarQube Cloud issues, measures, and branch gate status.",
    execute: async () => {
      const result = await scoutRepository(config);
      return {
        gatePassing: result.gatePassing,
        findingCount: result.findings.length,
        findings: result.findings.map((f) => ({
          issueKey: f.issueKey,
          file: f.file,
          line: f.line ?? 1,
          rule: f.rule,
          type: f.type ?? "CODE_SMELL",
          severity: f.severity,
          message: f.message,
        })),
      };
    },
  });

  const planTool = tool({
    name: "plan_safe_task",
    description: "Rank candidate findings by risk policy and select one safe, bounded single-file task.",
    inputSchema: {
      runId: "string",
      findingsJson: "string",
      handledKeysJson: "string",
    },
    execute: async (input) => {
      const findings = JSON.parse(requireString(input["findingsJson"], "findingsJson"));
      const handled = new Set<string>(JSON.parse(requireString(input["handledKeysJson"], "handledKeysJson")));
      const result = planTasks(requireString(input["runId"], "runId"), findings, config.maxRetries, handled);
      return {
        hasSelected: Boolean(result.selected),
        selectedTaskId: result.selected?.taskId ?? null,
        totalRecords: result.taskRecords.length,
      };
    },
  });

  const tirionTool = tool({
    name: "run_tirion_fix",
    description: "Invoke Tirion headlessly inside an isolated git worktree branch to remediate a single SonarQube finding.",
    inputSchema: {
      taskJson: "string",
      retryFeedback: "string",
    },
    execute: async (input) => {
      const task = JSON.parse(requireString(input["taskJson"], "taskJson")) as PlannedTask;
      const feedbackRaw = input["retryFeedback"];
      const retryFeedback = typeof feedbackRaw === "string" && feedbackRaw.length > 0 ? feedbackRaw : undefined;
      const result = await runTirionWorker(task, config, retryFeedback);
      return {
        taskId: result.taskId,
        branch: result.branch,
        sessionId: result.sessionId,
        exitCode: result.exitCode,
        filesChanged: result.filesChanged,
        tokensUsed: result.tokensUsed,
        estimatedCostUsd: result.estimatedCostUsd,
        diffSummary: result.diffSummary,
      };
    },
  });

  const verifyTool = tool({
    name: "verify_quality_gate",
    description: "Run target repository tests and SonarQube Cloud quality-gate verification on an isolated branch.",
    inputSchema: {
      workerJson: "string",
    },
    execute: async (input) => {
      const worker = JSON.parse(requireString(input["workerJson"], "workerJson")) as WorkerResult;
      const verification = await verify(worker, config);
      return {
        taskId: verification.taskId,
        testsPassed: verification.testsPassed,
        qualityGatePassed: verification.qualityGatePassed,
        testOutputPath: verification.testOutputPath,
        sonarAnalysisRef: verification.sonarAnalysisRef,
        sonarAnalysisUrl: verification.sonarAnalysisUrl ?? null,
      };
    },
  });

  const reportTool = tool({
    name: "write_morning_report",
    description: "Persist the honest Morning Report Markdown and JSON summary manifest.",
    inputSchema: {
      stateJson: "string",
    },
    execute: async (input) => {
      const state = JSON.parse(requireString(input["stateJson"], "stateJson")) as RunState;
      await writeMorningReport(state, config.runsDir);
      return {
        reportWritten: true,
        runsDir: config.runsDir,
      };
    },
  });

  const scoutAgent = agent({
    id: "scout",
    name: "SonarQube Scout",
    model: modelId,
    instructions:
      "Read SonarQube Cloud open issues, measures, and main-branch quality gate status without modifying repository files.",
    tools: [scoutTool],
    handoffs: ["planner"],
  });

  const plannerAgent = agent({
    id: "planner",
    name: "Scope Planner",
    model: modelId,
    instructions:
      "Exclude auth, billing, payment, infra, migration, and secret paths. Select exactly one low- or medium-risk single-file task per cycle.",
    tools: [planTool],
    handoffs: ["worker", "reporter"],
  });

  const workerAgent = agent({
    id: "worker",
    name: "Tirion Remediation Worker",
    model: modelId,
    instructions:
      "Execute headless Tirion edits strictly inside the isolated git worktree branch and summarize the diff without weakening quality checks.",
    tools: [tirionTool],
    handoffs: ["verifier"],
  });

  const verifierAgent = agent({
    id: "verifier",
    name: "Quality Gate Verifier",
    model: modelId,
    instructions:
      "Run the target repository test suite and SonarQube branch analysis. Never mark a task passed unless both tests and the unchanged gate return OK.",
    tools: [verifyTool],
    handoffs: ["worker", "reporter"],
  });

  const reporterAgent = agent({
    id: "reporter",
    name: "Morning Reporter",
    model: modelId,
    instructions:
      "Record honest outcomes, opened review-only pull requests, escalated failures, and protected exclusions in runs/morning-report.md.",
    tools: [reportTool],
  });

  return createOmega({
    defaultAgent: "scout",
    agents: [scoutAgent, plannerAgent, workerAgent, verifierAgent, reporterAgent],
  });
}

export function describeOmegaCrew(app: OmegaApp): { agentIds: string[]; toolNames: string[] } {
  const agentIds = ["scout", "planner", "worker", "verifier", "reporter"].filter((id) => {
    try {
      app.getAgent(id);
      return true;
    } catch {
      return false;
    }
  });
  return {
    agentIds,
    toolNames: [
      "scout_sonarqube",
      "plan_safe_task",
      "run_tirion_fix",
      "verify_quality_gate",
      "write_morning_report",
    ],
  };
}
