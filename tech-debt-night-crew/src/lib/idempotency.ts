import type { RunState } from "../types.js";

export function idempotencyKey(runId: string, taskId: string, action: string): string {
  return `${runId}:${taskId}:${action}`;
}

export function alreadyDone(state: RunState, key: string): boolean {
  return state.completedSteps.some((step) => step.idempotencyKey === key);
}
