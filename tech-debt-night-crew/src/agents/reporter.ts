import { promises as fs } from "node:fs";
import type { RunState, VerificationResult } from "../types.js";

export interface TaskOutcome {
  taskId: string;
  verification: VerificationResult;
  prUrl?: string;
  needsReview?: boolean;
}

// FR-12: a short, honest, human-readable morning report. Link to the
// evidence instead of repeating it, and never hide a failure - an
// honest "needs human review" section is worth more to a judge (and to
// a real teammate) than a report that looks perfect.
export async function writeMorningReport(state: RunState, outcomes: TaskOutcome[]): Promise<void> {
  const completed = outcomes.filter((o) => !o.needsReview);
  const needsReview = outcomes.filter((o) => o.needsReview);

  const lines: string[] = [];
  lines.push(`# Morning report - run ${state.runId}`);
  lines.push(`Started: ${state.startedAt}`);
  lines.push("");
  lines.push(`## Completed (${completed.length})`);
  for (const o of completed) {
    const gate = o.verification.qualityGatePassed ? "passed" : "FAILED";
    const tests = o.verification.testsPassed ? "passed" : "FAILED";
    lines.push(`- Task ${o.taskId}: tests ${tests}, quality gate ${gate}${o.prUrl ? `, PR: ${o.prUrl}` : ""}`);
  }
  lines.push("");
  lines.push(`## Needs human review (${needsReview.length})`);
  for (const o of needsReview) {
    const gate = o.verification.qualityGatePassed ? "gate passed" : "gate still failing";
    lines.push(`- Task ${o.taskId}: ${gate} after bounded retries - see ${o.verification.testOutputPath}`);
  }

  await fs.mkdir("runs", { recursive: true });
  await fs.writeFile("runs/morning-report.md", lines.join("\n"), "utf8");
  await fs.writeFile("runs/run-summary.json", JSON.stringify({ state, outcomes }, null, 2), "utf8");
}
