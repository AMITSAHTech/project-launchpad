import { buildSanitizedChildEnv, runCommand } from "./exec.js";
import { assertValidBranchName } from "./git.js";
import { redactSecrets } from "./logger.js";
import type { ScoutFinding, SonarMetricsSnapshot, WorkerConfig } from "../types.js";

const FETCH_TIMEOUT_MS = 30_000;

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
}

function assertConfigured(config: WorkerConfig): void {
  if (!config.sonarToken || !config.sonarProjectKey) {
    throw new Error(
      "SonarQube Cloud credentials missing. Set SONARQUBE_TOKEN and SONARQUBE_PROJECT_KEY in your environment.",
    );
  }
  const parsedUrl = new URL(config.sonarUrl);
  const isLoopback = parsedUrl.hostname === "127.0.0.1" || parsedUrl.hostname === "localhost";
  if (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && isLoopback)) {
    throw new Error("SONARQUBE_URL must use https:// (http:// is allowed only for loopback).");
  }
}

export function isNonMainBranchForbiddenError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /non main branches/i.test(msg) || /403/.test(msg);
}

export async function triggerAnalysis(
  worktreeDir: string,
  branch: string,
  config: WorkerConfig,
  pullRequest?: { number: number; baseBranch: string },
): Promise<{ ok: boolean; output: string; analysisUrl?: string; ceTaskId?: string }> {
  assertConfigured(config);
  const safeBranch = assertValidBranchName(branch);
  const args = [
    `-Dsonar.projectKey=${config.sonarProjectKey}`,
    `-Dsonar.host.url=${config.sonarUrl}`,
  ];
  if (pullRequest) {
    const safeBase = assertValidBranchName(pullRequest.baseBranch);
    args.push(
      `-Dsonar.pullrequest.key=${pullRequest.number}`,
      `-Dsonar.pullrequest.branch=${safeBranch}`,
      `-Dsonar.pullrequest.base=${safeBase}`,
    );
  } else {
    args.push(`-Dsonar.branch.name=${safeBranch}`);
  }
  if (config.sonarOrg) {
    args.push(`-Dsonar.organization=${config.sonarOrg}`);
  }

  const res = await runCommand(config.sonarScannerCmd, args, {
    cwd: worktreeDir,
    timeoutMs: 300_000,
    env: buildSanitizedChildEnv({
      SONAR_TOKEN: config.sonarToken,
    }),
  });

  const rawCombined = redactSecrets((res.stdout + "\n" + res.stderr).trim());
  const ceMatch = rawCombined.match(/api\/ce\/task\?id=([A-Za-z0-9_-]+)/);
  const analysisUrl = pullRequest
    ? `${config.sonarUrl}/dashboard?id=${encodeURIComponent(config.sonarProjectKey)}&pullRequest=${encodeURIComponent(String(pullRequest.number))}`
    : `${config.sonarUrl}/dashboard?id=${encodeURIComponent(config.sonarProjectKey)}&branch=${encodeURIComponent(safeBranch)}`;

  return {
    ok: res.exitCode === 0,
    output: rawCombined.slice(-1000),
    ...(res.exitCode === 0 ? { analysisUrl } : {}),
    ...(ceMatch?.[1] ? { ceTaskId: ceMatch[1] } : {}),
  };
}

export async function waitForCeTask(
  config: WorkerConfig,
  ceTaskId: string,
  timeoutMs = 120_000,
): Promise<boolean> {
  assertConfigured(config);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const url = `${config.sonarUrl}/api/ce/task?id=${encodeURIComponent(ceTaskId)}`;
    const res = await fetch(url, {
      headers: authHeaders(config.sonarToken),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { task?: { status?: string } };
    const status = body.task?.status;
    if (status === "SUCCESS") return true;
    if (status === "FAILED" || status === "CANCELED") return false;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return false;
}

export async function fetchOpenIssues(
  config: WorkerConfig,
  branch?: string,
  pullRequestNumber?: number,
): Promise<ScoutFinding[]> {
  assertConfigured(config);
  const params = new URLSearchParams({
    componentKeys: config.sonarProjectKey,
    resolved: "false",
    types: "CODE_SMELL,BUG",
    ps: "100",
  });
  if (pullRequestNumber !== undefined) {
    params.set("pullRequest", String(pullRequestNumber));
  } else if (branch) {
    params.set("branch", assertValidBranchName(branch));
  }

  const url = `${config.sonarUrl}/api/issues/search?${params.toString()}`;
  const res = await fetch(url, {
    headers: authHeaders(config.sonarToken),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(
      `SonarQube issues search failed: ${res.status} ${redactSecrets(await res.text()).slice(0, 300)}`,
    );
  }

  const body = (await res.json()) as {
    issues?: Array<{
      key: string;
      component: string;
      line?: number;
      rule: string;
      type?: string;
      severity: string;
      message: string;
    }>;
  };

  return (body.issues ?? [])
    .filter((issue) => issue.type === "BUG" || issue.type === "CODE_SMELL")
    .map((issue) => {
      const colonIdx = issue.component.indexOf(":");
      const relativePath = colonIdx >= 0 ? issue.component.slice(colonIdx + 1) : issue.component;
      const mappedType: "CODE_SMELL" | "BUG" | "FLAKY_TEST" =
        issue.type === "BUG" ? "BUG" : "CODE_SMELL";

      return {
        issueKey: issue.key,
        file: relativePath,
        ...(typeof issue.line === "number" ? { line: issue.line } : {}),
        rule: issue.rule,
        type: mappedType,
        severity: issue.severity,
        message: issue.message,
      };
    });
}

export async function qualityGatePasses(
  config: WorkerConfig,
  branch = "main",
  pullRequestNumber?: number,
): Promise<boolean> {
  assertConfigured(config);
  const params = new URLSearchParams({
    projectKey: config.sonarProjectKey,
  });
  if (pullRequestNumber !== undefined) {
    params.set("pullRequest", String(pullRequestNumber));
  } else {
    params.set("branch", assertValidBranchName(branch));
  }
  const url = `${config.sonarUrl}/api/qualitygates/project_status?${params.toString()}`;
  const res = await fetch(url, {
    headers: authHeaders(config.sonarToken),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(
      `SonarQube quality gate check failed: ${res.status} ${redactSecrets(await res.text()).slice(0, 300)}`,
    );
  }
  const body = (await res.json()) as { projectStatus?: { status?: string } };
  return body.projectStatus?.status === "OK";
}

export async function fetchProjectMeasures(
  config: WorkerConfig,
  branch = "main",
): Promise<Partial<SonarMetricsSnapshot>> {
  assertConfigured(config);
  const params = new URLSearchParams({
    component: config.sonarProjectKey,
    metricKeys: "bugs,code_smells,cognitive_complexity,coverage,duplicated_lines_density,alert_status",
    branch: assertValidBranchName(branch),
  });
  const url = `${config.sonarUrl}/api/measures/component?${params.toString()}`;
  const res = await fetch(url, {
    headers: authHeaders(config.sonarToken),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    return {};
  }

  const body = (await res.json()) as {
    component?: {
      measures?: Array<{ metric: string; value?: string }>;
    };
  };

  const map = new Map<string, string>();
  for (const measure of body.component?.measures ?? []) {
    if (measure.value !== undefined) {
      map.set(measure.metric, measure.value);
    }
  }

  const gateRaw = map.get("alert_status");
  const gateStatus: "OK" | "FAILED" | "UNKNOWN" =
    gateRaw === "OK" ? "OK" : gateRaw === "ERROR" ? "FAILED" : "UNKNOWN";

  return {
    qualityGateAfter: gateStatus,
    bugsAfter: Number(map.get("bugs") ?? 0),
    codeSmellsAfter: Number(map.get("code_smells") ?? 0),
    cognitiveComplexityHotspotsAfter: Number(map.get("cognitive_complexity") ?? 0),
    coveragePercentAfter: Number(map.get("coverage") ?? 0),
    duplicatedLinesDensityAfter: Number(map.get("duplicated_lines_density") ?? 0),
  };
}
