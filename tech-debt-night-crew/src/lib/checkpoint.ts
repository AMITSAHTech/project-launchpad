import { promises as fs } from "node:fs";
import path from "node:path";
import type { LiveRunStatePayload, RunState } from "../types.js";

export async function writeJsonAtomic(filePath: string, payload: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf8");
  await fs.rename(tmp, filePath);
}

export class CheckpointStore {
  constructor(private readonly filePath: string) {}

  async load(): Promise<RunState | null> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      return JSON.parse(raw) as RunState;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async save(state: RunState): Promise<void> {
    await writeJsonAtomic(this.filePath, state);
  }
}

export function toLiveRunStatePayload(state: RunState, verificationPath: string): LiveRunStatePayload {
  const startedMs = Date.parse(state.startedAt);
  const nowMs = Date.now();
  const elapsedHours = Number.isFinite(startedMs) ? Math.max(0, (nowMs - startedMs) / 3_600_000) : 0;
  const activeIdx = state.currentTaskId
    ? Math.max(
        0,
        state.tasks.findIndex((t) => t.id === state.currentTaskId),
      )
    : 0;

  return {
    runId: state.runId,
    githubRepo: state.githubRepo,
    sonarProjectKey: state.sonarProjectKey,
    verificationPath,
    pid: state.pid,
    heartbeatAt: state.heartbeatAt,
    status: state.status,
    currentStage: state.currentStage,
    currentTaskIndex: activeIdx,
    currentStepIndex: state.stepIndex,
    elapsedHours: Number(elapsedHours.toFixed(4)),
    targetHours: state.targetHours,
    tokensUsed: state.tokensUsed,
    estimatedCostUsd: Number(state.estimatedCostUsd.toFixed(4)),
    budgetCapUsd: state.budgetCapUsd,
    crashCount: state.crashCount,
    duplicatePrsPrevented: state.duplicatePrsPrevented,
    lastCheckpointAt: state.lastCheckpointAt,
    startedAt: state.startedAt,
    tasks: state.tasks,
    checkpoints: state.checkpoints,
    logs: state.logs.slice(-400),
    metrics: state.metrics,
  };
}
