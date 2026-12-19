import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { VerificationResult, WorkerResult } from "../types.js";
import { triggerAnalysis, fetchOpenIssues, qualityGatePasses } from "../lib/sonarqube.js";

const run = promisify(execFile);

// FR-5: run tests, trigger a fresh SonarQube analysis, and read back
// issues + the quality gate. A task only "passes" if every one of these
// is independently true - never let a task succeed on partial evidence
// (SRS section 2.4: the gate must genuinely pass, never be weakened or
// worked around).
export async function verify(worker: WorkerResult, testCommand: string[]): Promise<VerificationResult> {
  const testOutputPath = path.join("runs", "test-results", `${worker.taskId}.log`);
  let testsPassed = true;

  try {
    const { stdout } = await run(testCommand[0], testCommand.slice(1));
    await writeLog(testOutputPath, stdout);
  } catch (err) {
    testsPassed = false;
    const execErr = err as { stdout?: string };
    await writeLog(testOutputPath, execErr.stdout ?? String(err));
  }

  const analysisOutput = await triggerAnalysis();
  const [newIssues, qualityGatePassed] = await Promise.all([fetchOpenIssues(), qualityGatePasses()]);

  return {
    taskId: worker.taskId,
    testsPassed,
    testOutputPath,
    sonarAnalysisRef: analysisOutput.slice(0, 400),
    qualityGatePassed,
    newIssues,
  };
}

async function writeLog(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf8");
}
