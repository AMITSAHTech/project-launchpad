import { describe, expect, it } from "vitest";

import { createInitialRunState, DEFAULT_CLOUD_CONFIG } from "@/lib/mock-run-data";
import {
  advanceRunnerStep,
  buildNightShiftLogText,
  buildRunSummaryJson,
  resumeFromCheckpoint,
  triggerPullThePlugCrash,
} from "@/lib/runner-engine";
import { parseCloudConfig, parseRunState } from "@/lib/schemas";
import type { RunState } from "@/lib/types";

describe("Night Crew Runner Engine", () => {
  it("completes the full cycle, enforces policy skip, retries boundedly, and escalates failing tasks", () => {
    let state: RunState = { ...createInitialRunState(DEFAULT_CLOUD_CONFIG), status: "running" };
    let guard = 0;

    while (state.status !== "completed" && guard < 100) {
      state = advanceRunnerStep(state, DEFAULT_CLOUD_CONFIG);
      guard += 1;
    }

    expect(state.status).toBe("completed");
    expect(state.tasks.filter((t) => t.outcome === "pr_opened")).toHaveLength(3);
    expect(state.tasks.filter((t) => t.outcome === "needs_human_review")).toHaveLength(1);
    expect(state.tasks.filter((t) => t.outcome === "skipped")).toHaveLength(1);
    expect(state.metrics.qualityGateAfter).toBe("OK");
  });

  it("survives a Pull-the-Plug crash mid-task and resumes idempotently without duplicating PRs", () => {
    let state: RunState = { ...createInitialRunState(DEFAULT_CLOUD_CONFIG), status: "running" };

    // Advance through schedule -> scout -> planner -> tirion (externalSideEffectDone = true)
    for (let i = 0; i < 4; i += 1) {
      state = advanceRunnerStep(state, DEFAULT_CLOUD_CONFIG);
    }
    expect(state.checkpoints.at(-1)?.externalSideEffectDone).toBe(true);

    // Pull the plug mid-verifier
    state = triggerPullThePlugCrash(state);
    expect(state.status).toBe("crashed");
    expect(state.crashCount).toBe(1);

    // Resume from checkpoint
    state = resumeFromCheckpoint(state);
    expect(state.status).toBe("running");
    expect(state.duplicatePrsPrevented).toBe(1);
    expect(state.logs.some((l) => l.severity === "RECOVERY")).toBe(true);

    // Complete remaining steps and verify exact PR count
    let guard = 0;
    while (state.status !== "completed" && guard < 100) {
      state = advanceRunnerStep(state, DEFAULT_CLOUD_CONFIG);
      guard += 1;
    }
    expect(state.tasks.filter((t) => t.outcome === "pr_opened")).toHaveLength(3);
  });

  it("enforces the spend ceiling and pauses cleanly before exceeding budgetCapUsd", () => {
    const tightConfig = { ...DEFAULT_CLOUD_CONFIG, budgetCapUsd: 0.05 };
    let state: RunState = { ...createInitialRunState(tightConfig), status: "running" };

    state = advanceRunnerStep(state, tightConfig);
    state = advanceRunnerStep(state, tightConfig);

    expect(state.status).toBe("paused");
    expect(state.estimatedCostUsd).toBeLessThanOrEqual(tightConfig.budgetCapUsd);
    expect(
      state.logs.some((l) => l.severity === "WARN" && l.message.includes("Spend ceiling")),
    ).toBe(true);
  });

  it("exports valid JSON summary and ISO-8601 log text", () => {
    let state: RunState = { ...createInitialRunState(DEFAULT_CLOUD_CONFIG), status: "running" };
    state = advanceRunnerStep(state, DEFAULT_CLOUD_CONFIG);

    const summary = JSON.parse(buildRunSummaryJson(state, DEFAULT_CLOUD_CONFIG));
    expect(summary.run_id).toBe("run-20261218-01");
    expect(summary.checkpoints.length).toBeGreaterThan(0);

    const logText = buildNightShiftLogText(state);
    expect(logText).toContain("[Orchestrator]");
  });

  it("escalates failing tasks according to configurable maxRetries", () => {
    const twoRetryConfig = { ...DEFAULT_CLOUD_CONFIG, maxRetries: 2 };
    let state: RunState = { ...createInitialRunState(twoRetryConfig), status: "running" };
    let guard = 0;

    while (state.status !== "completed" && guard < 100) {
      state = advanceRunnerStep(state, twoRetryConfig);
      guard += 1;
    }

    const escalated = state.tasks.find((t) => t.id === "task-04");
    expect(state.status).toBe("completed");
    expect(escalated?.outcome).toBe("needs_human_review");
    expect(escalated?.attemptCount).toBe(2);
    expect(escalated?.maxAttempts).toBe(2);
  });

  it("validates RunState and CloudConfig payloads with Zod runtime schemas", () => {
    const initialRun = createInitialRunState(DEFAULT_CLOUD_CONFIG);
    expect(parseRunState(initialRun)?.runId).toBe(initialRun.runId);
    expect(parseCloudConfig(DEFAULT_CLOUD_CONFIG)?.githubRepo).toBe(
      DEFAULT_CLOUD_CONFIG.githubRepo,
    );

    expect(parseRunState({ runId: 123, status: "unknown" })).toBeNull();
    expect(parseRunState(null)).toBeNull();

    expect(parseCloudConfig({ ...DEFAULT_CLOUD_CONFIG, budgetCapUsd: -1 })).toBeNull();
    expect(parseCloudConfig({ ...DEFAULT_CLOUD_CONFIG, maxRetries: 5 })).toBeNull();
    expect(parseCloudConfig({ ...DEFAULT_CLOUD_CONFIG, githubRepo: "invalid-repo" })).toBeNull();
  });
});
