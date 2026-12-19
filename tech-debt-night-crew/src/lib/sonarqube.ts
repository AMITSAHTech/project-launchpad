import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ScoutFinding } from "../types.js";

const run = promisify(execFile);

// Confirmed in research (SRS section 8.1, 8.2): the standalone SonarQube
// CLI's `sonar analyze` command triggers secrets scanning + analysis and
// works without a Vortex subscription. Reading results back uses
// SonarQube's long-standing public REST API directly rather than
// guessing at the CLI's JSON output format - verify field names against
// the current docs.sonarsource.com Web API reference before the long
// run; this project was authored without live network access to
// re-confirm them in this pass.
//
// If your SonarQube Cloud plan DOES include Vortex, you can swap these
// two read functions for Tirion's connected SonarQube tools instead -
// only this file should need to change; every caller just wants a
// ScoutFinding[] and a boolean.

const BASE_URL = process.env.SONARQUBE_URL ?? "https://sonarcloud.io";
const TOKEN = process.env.SONARQUBE_TOKEN;
const PROJECT_KEY = process.env.SONARQUBE_PROJECT_KEY;

function requireConfig(): void {
  if (!TOKEN || !PROJECT_KEY) {
    throw new Error("Set SONARQUBE_TOKEN and SONARQUBE_PROJECT_KEY in your environment - see .env.example.");
  }
}

function authHeader(): Record<string, string> {
  return { Authorization: `Bearer ${TOKEN}` };
}

export async function triggerAnalysis(): Promise<string> {
  const { stdout } = await run("sonar", ["analyze"]);
  return stdout;
}

export async function fetchOpenIssues(): Promise<ScoutFinding[]> {
  requireConfig();
  const url = `${BASE_URL}/api/issues/search?componentKeys=${encodeURIComponent(PROJECT_KEY as string)}&resolved=false&ps=50`;
  const res = await fetch(url, { headers: authHeader() });
  if (!res.ok) throw new Error(`SonarQube issues search failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as {
    issues: Array<{ key: string; component: string; rule: string; severity: string; message: string }>;
  };
  return body.issues.map((i) => ({
    issueKey: i.key,
    file: i.component,
    rule: i.rule,
    severity: i.severity,
    message: i.message,
  }));
}

export async function qualityGatePasses(branch = "main"): Promise<boolean> {
  requireConfig();
  const url = `${BASE_URL}/api/qualitygates/project_status?projectKey=${encodeURIComponent(PROJECT_KEY as string)}&branch=${encodeURIComponent(branch)}`;
  const res = await fetch(url, { headers: authHeader() });
  if (!res.ok) throw new Error(`SonarQube quality gate check failed: ${res.status} ${await res.text()}`);
  const body = (await res.json()) as { projectStatus: { status: string } };
  return body.projectStatus.status === "OK";
}
