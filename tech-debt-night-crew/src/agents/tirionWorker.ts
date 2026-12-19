import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { PlannedTask, WorkerResult } from "../types.js";

const run = promisify(execFile);

// FR-4: invoke Tirion headlessly on an isolated branch/worktree.
// Confirmed in research: Tirion's CLI supports a non-interactive
// `--prompt` mode intended for exactly this kind of automation (SRS
// section 4.3, 8.1). Flags beyond --prompt (JSON output, exit-code
// conventions) should be checked against Tirion's own automation/CI docs
// before the long run - this research pass didn't pin down every flag.
export async function runTirionWorker(task: PlannedTask, branch: string): Promise<WorkerResult> {
  const prompt =
    `Fix SonarQube issue ${task.finding.issueKey} (${task.finding.rule}) in ${task.finding.file}. ` +
    `${task.finding.message} Make the smallest safe change, run the relevant tests, and summarize the diff. ` +
    `Acceptance criteria: ${task.acceptanceCriteria}`;

  try {
    const { stdout } = await run("tirion", ["--prompt", prompt], { cwd: process.cwd() });
    return { taskId: task.taskId, branch, diffSummary: stdout, exitCode: 0 };
  } catch (err) {
    const execErr = err as { stdout?: string; code?: number };
    return {
      taskId: task.taskId,
      branch,
      diffSummary: execErr.stdout ?? "",
      exitCode: typeof execErr.code === "number" ? execErr.code : 1,
    };
  }
}
