import { createHash } from "node:crypto";
import type { RunState } from "../types.js";

// FR-8: every external side effect (opening a PR, posting a comment,
// updating an issue) carries a stable key derived from run + task + step,
// so a resumed run never repeats a finished, externally-visible action.
// Keying off the run ID too means a key from a stale/abandoned run never
// collides with the current one.
export function idempotencyKey(runId: string, taskId: string, stepId: string): string {
  return createHash("sha256").update(`${runId}:${taskId}:${stepId}`).digest("hex").slice(0, 16);
}

export function alreadyDone(state: RunState, key: string): boolean {
  return state.completedSteps.some((s) => s.idempotencyKey === key);
}
