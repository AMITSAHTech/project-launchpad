import { describe, expect, it } from "vitest";

import { createEmptyRunState, DEFAULT_RUNNER_CONFIG } from "@/lib/empty-state";
import { PIPELINE_STAGES } from "@/lib/pipeline-stages";
import { buildNightShiftLogText, buildRunSummaryJson } from "@/lib/runner-client";
import { parseRunState, parseRunnerConfig } from "@/lib/schemas";

describe("Night Crew Live Runner Client & Schemas", () => {
  it("provides an honest empty RunState with zero fabricated tasks, PRs, or logs", () => {
    const empty = createEmptyRunState(DEFAULT_RUNNER_CONFIG);
    expect(empty.runId).toBe("awaiting-runner");
    expect(empty.status).toBe("idle");
    expect(empty.tasks).toHaveLength(0);
    expect(empty.checkpoints).toHaveLength(0);
    expect(empty.logs).toHaveLength(0);
    expect(empty.metrics.qualityGateBefore).toBe("UNKNOWN");
    expect(empty.metrics.qualityGateAfter).toBe("UNKNOWN");
    expect(parseRunState(empty)?.runId).toBe("awaiting-runner");
  });

  it("validates RunnerConfig and rejects invalid URLs or negative budgets", () => {
    expect(parseRunnerConfig(DEFAULT_RUNNER_CONFIG)?.runnerEndpoint).toBe(
      "http://127.0.0.1:8787/run-state",
    );
    expect(
      parseRunnerConfig({ ...DEFAULT_RUNNER_CONFIG, runnerEndpoint: "ftp://invalid" }),
    ).toBeNull();
    expect(parseRunnerConfig({ ...DEFAULT_RUNNER_CONFIG, budgetCapUsd: -1 })).toBeNull();
    expect(parseRunnerConfig({ ...DEFAULT_RUNNER_CONFIG, maxRetries: 99 })).toBeNull();
  });

  it("validates RunState payloads emitted by tech-debt-night-crew and rejects malformed objects", () => {
    const valid = {
      ...createEmptyRunState(DEFAULT_RUNNER_CONFIG),
      runId: "run-20261219-abc123",
      status: "running" as const,
      pid: 4242,
      heartbeatAt: "2026-12-19T11:30:00.000Z",
      elapsedHours: 0.25,
      metrics: {
        ...createEmptyRunState(DEFAULT_RUNNER_CONFIG).metrics,
        qualityGateBefore: "FAILED" as const,
        qualityGateAfter: "OK" as const,
      },
    };
    expect(parseRunState(valid)?.pid).toBe(4242);
    expect(parseRunState({ runId: 123, status: "bogus" })).toBeNull();
    expect(parseRunState(null)).toBeNull();

    // Non-HTTP(S) URLs rejected by HttpUrlSchema
    expect(
      parseRunState({
        ...valid,
        tasks: [
          {
            id: "t1",
            sonarKey: "k1",
            rule: "typescript:S1125",
            severity: "MINOR",
            type: "CODE_SMELL",
            filePath: "src/a.ts",
            line: 1,
            title: "Redundant boolean",
            blastRadius: "low",
            branchName: "night-shift/t1",
            idempotencyKey: "k",
            attemptCount: 1,
            maxAttempts: 3,
            outcome: "pr_opened",
            prUrl: "javascript:alert(1)",
            tokensUsed: 10,
          },
        ],
      }),
    ).toBeNull();
  });

  it("defines all six pipeline architecture stages", () => {
    expect(PIPELINE_STAGES.map((s) => s.id)).toEqual([
      "schedule",
      "scout",
      "planner",
      "tirion",
      "verifier",
      "reporter",
    ]);
  });

  it("exports valid JSON summary and ISO-8601 log text", () => {
    const state = {
      ...createEmptyRunState(DEFAULT_RUNNER_CONFIG),
      runId: "run-live-01",
      logs: [
        {
          id: "l1",
          timestamp: "2026-12-19T11:30:00.000Z",
          runId: "run-live-01",
          taskId: "system",
          agent: "Orchestrator" as const,
          severity: "INFO" as const,
          message: "Worker started",
        },
      ],
    };

    const summary = JSON.parse(buildRunSummaryJson(state, DEFAULT_RUNNER_CONFIG));
    expect(summary.run_id).toBe("run-live-01");
    expect(buildNightShiftLogText(state)).toContain("[Orchestrator] Worker started");
  });
});
