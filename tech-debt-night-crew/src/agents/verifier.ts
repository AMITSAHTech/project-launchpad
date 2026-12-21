import { promises as fs } from "node:fs";
import path from "node:path";
import { buildSanitizedChildEnv, runCommand } from "../lib/exec.js";
import { redactSecrets } from "../lib/logger.js";
import {
  fetchOpenIssues,
  isNonMainBranchForbiddenError,
  qualityGatePasses,
  triggerAnalysis,
  waitForCeTask,
} from "../lib/sonarqube.js";
import type { VerificationResult, WorkerConfig, WorkerResult } from "../types.js";

/**
 * Independent verifier agent.
 * Executes the target repository's test suite inside the isolated worktree with a sanitized
 * environment (no worker tokens inherited), triggers a fresh SonarQube analysis against the
 * fix branch (or pull request on SonarQube Cloud Free Tier), and checks the unchanged gate.
 */
export async function verify(
  worker: WorkerResult,
  config: WorkerConfig,
  pullRequestNumber?: number,
): Promise<VerificationResult> {
  const testResultsDir = path.resolve(config.runsDir, "test-results");
  await fs.mkdir(testResultsDir, { recursive: true });
  const safeTaskId = worker.taskId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const testOutputPath = path.resolve(testResultsDir, `${safeTaskId}.log`);
  if (!testOutputPath.startsWith(testResultsDir + path.sep)) {
    throw new Error(`Refusing test log path outside test-results directory: ${safeTaskId}`);
  }

  const [testBin, ...testArgs] = config.testCommand;
  const testExec = await runCommand(testBin ?? "npm", testArgs.length > 0 ? testArgs : ["test"], {
    cwd: worker.worktreePath,
    timeoutMs: 300_000,
    env: buildSanitizedChildEnv({ CI: "true" }),
  });

  const testsPassed = testExec.exitCode === 0;
  const combinedTestLog = redactSecrets(
    [
      `$ ${config.testCommand.join(" ")} (cwd=${worker.worktreePath})`,
      `exit_code=${testExec.exitCode}`,
      "",
      testExec.stdout,
      testExec.stderr,
    ].join("\n"),
  );
  await fs.writeFile(testOutputPath, combinedTestLog, "utf8");

  if (!config.sonarToken || !config.sonarProjectKey) {
    return {
      taskId: worker.taskId,
      testsPassed,
      testOutputPath,
      sonarAnalysisRef: "SonarQube Cloud unconfigured (set SONARQUBE_TOKEN and SONARQUBE_PROJECT_KEY).",
      qualityGatePassed: false,
      newIssues: [],
    };
  }

  const prArg =
    pullRequestNumber !== undefined
      ? { number: pullRequestNumber, baseBranch: config.baseBranch }
      : undefined;

  const analysis = await triggerAnalysis(worker.worktreePath, worker.branch, config, prArg);
  if (!analysis.ok) {
    const autoAnalysisEnabled = /Automatic Analysis is enabled/i.test(analysis.output);
    return {
      taskId: worker.taskId,
      testsPassed,
      testOutputPath,
      sonarAnalysisRef: autoAnalysisEnabled
        ? "SonarQube Automatic Analysis is enabled on this project; push the branch or open a PR to trigger verification, or disable Automatic Analysis to use sonar-scanner-npm."
        : `Scanner exited non-zero: ${analysis.output.slice(0, 350)}`,
      qualityGatePassed: false,
      newIssues: [],
    };
  }

  if (analysis.ceTaskId) {
    await waitForCeTask(config, analysis.ceTaskId, 120_000);
  }

  try {
    const [newIssues, qualityGatePassed] = await Promise.all([
      fetchOpenIssues(config, worker.branch, pullRequestNumber),
      qualityGatePasses(config, worker.branch, pullRequestNumber),
    ]);

    return {
      taskId: worker.taskId,
      testsPassed,
      testOutputPath,
      sonarAnalysisRef: analysis.output.slice(0, 400),
      ...(analysis.analysisUrl ? { sonarAnalysisUrl: analysis.analysisUrl } : {}),
      qualityGatePassed,
      newIssues,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const planHint = isNonMainBranchForbiddenError(err)
      ? " (SonarQube Cloud Free Tier blocks non-main branch API reads; using pull-request analysis mode resolves this.)"
      : "";
    return {
      taskId: worker.taskId,
      testsPassed,
      testOutputPath,
      sonarAnalysisRef: `SonarQube API check failed: ${redactSecrets(msg)}${planHint}`,
      ...(analysis.analysisUrl ? { sonarAnalysisUrl: analysis.analysisUrl } : {}),
      qualityGatePassed: false,
      newIssues: [],
    };
  }
}
