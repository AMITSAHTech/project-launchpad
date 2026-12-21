import { parseRunState, parseRunnerConfig } from "@/lib/schemas";
import type { RunState, RunnerConfig } from "@/lib/types";

const CONFIG_KEY = "night-crew.runner-config.v2";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadPersistedRunnerConfig(): RunnerConfig | null {
  if (!canUseStorage()) return null;
  try {
    const raw = window.localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    return parseRunnerConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function persistRunnerConfig(config: RunnerConfig): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export type FetchRunStateResult =
  | { status: "connected"; state: RunState }
  | { status: "awaiting_run" }
  | { status: "unreachable"; error: string };

export async function fetchLiveRunState(
  endpoint: string,
  timeoutMs = 3500,
): Promise<FetchRunStateResult> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });

    if (res.status === 204) {
      return { status: "awaiting_run" };
    }

    if (!res.ok) {
      return { status: "unreachable", error: `HTTP ${res.status} from ${endpoint}` };
    }

    const payload = await res.json();
    const parsed = parseRunState(payload);
    if (!parsed) {
      return { status: "unreachable", error: "Runner payload did not match RunState schema." };
    }

    return { status: "connected", state: parsed };
  } catch (err) {
    return {
      status: "unreachable",
      error: err instanceof Error ? err.message : "Network error reaching runner endpoint.",
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function buildRunSummaryJson(state: RunState, config: RunnerConfig): string {
  return JSON.stringify(
    {
      run_id: state.runId,
      github_repo: state.githubRepo ?? config.githubRepo,
      sonar_project_key: state.sonarProjectKey ?? config.sonarProjectKey,
      status: state.status,
      started_at: state.startedAt,
      heartbeat_at: state.heartbeatAt ?? null,
      elapsed_hours: Number(state.elapsedHours.toFixed(4)),
      target_hours: state.targetHours,
      tokens_used: state.tokensUsed,
      estimated_cost_usd: Number(state.estimatedCostUsd.toFixed(4)),
      budget_cap_usd: state.budgetCapUsd,
      crash_count: state.crashCount,
      duplicate_prs_prevented: state.duplicatePrsPrevented,
      quality_gate_before: state.metrics.qualityGateBefore,
      quality_gate_after: state.metrics.qualityGateAfter,
      tasks: state.tasks,
      checkpoints: state.checkpoints,
    },
    null,
    2,
  );
}

export function buildNightShiftLogText(state: RunState): string {
  return state.logs
    .map(
      (entry) =>
        `${entry.timestamp} | ${entry.severity.padEnd(8)} | ${entry.runId} | ${entry.taskId} | [${entry.agent}] ${entry.message}${entry.metadata ? ` (${entry.metadata})` : ""}`,
    )
    .join("\n");
}
