import { promises as fs } from "node:fs";
import path from "node:path";
import { loadWorkerConfig } from "../lib/config.js";
import { runCommand } from "../lib/exec.js";
import { isGitRepository } from "../lib/git.js";

interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
  required: boolean;
}

async function checkEnvFile(): Promise<boolean> {
  try {
    await fs.access(path.resolve(process.cwd(), ".env"));
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const config = loadWorkerConfig();
  const checks: CheckResult[] = [];

  const [majorStr, minorStr] = process.versions.node.split(".");
  const major = Number(majorStr);
  const minor = Number(minorStr);
  const nodeOk = major > 22 || (major === 22 && minor >= 18);
  checks.push({
    name: "Node.js version",
    ok: nodeOk,
    detail: `v${process.versions.node} (requires >=22.18.0)`,
    required: true,
  });

  const hasEnvFile = await checkEnvFile();
  checks.push({
    name: "Worker .env file",
    ok: hasEnvFile,
    detail: hasEnvFile ? "Found tech-debt-night-crew/.env" : "Missing — run `cp .env.example .env`",
    required: true,
  });

  const targetIsGit = await isGitRepository(config.targetRepoPath);
  const topLevelRes = targetIsGit
    ? await runCommand("git", ["rev-parse", "--show-toplevel"], { cwd: config.targetRepoPath })
    : null;
  const topLevel = topLevelRes?.exitCode === 0 ? path.resolve(topLevelRes.stdout.trim()) : null;
  const isOwnRepo = Boolean(topLevel && topLevel.toLowerCase() === path.resolve(config.targetRepoPath).toLowerCase());
  checks.push({
    name: "Target repo git checkout",
    ok: targetIsGit && isOwnRepo,
    detail:
      targetIsGit && isOwnRepo
        ? `${config.targetRepoPath} (standalone git repo)`
        : targetIsGit
          ? `${config.targetRepoPath} is nested inside ${topLevel} (recommended: push as its own public repo)`
          : `${config.targetRepoPath} is NOT yet initialized as its own git repo`,
    required: true,
  });

  const envChecks: Array<[string, string, boolean]> = [
    ["SONARQUBE_TOKEN", config.sonarToken, true],
    ["SONARQUBE_PROJECT_KEY", config.sonarProjectKey, true],
    ["SONARQUBE_ORG", config.sonarOrg, false],
    ["GITHUB_REPO", config.githubRepo, false],
  ];
  for (const [label, value, required] of envChecks) {
    checks.push({
      name: `Env ${label}`,
      ok: Boolean(value),
      detail: value ? "CONFIGURED" : "NOT SET",
      required,
    });
  }

  const ghAuth = await runCommand("gh", ["auth", "status"], { timeoutMs: 10_000 });
  checks.push({
    name: "GitHub CLI auth (gh)",
    ok: ghAuth.exitCode === 0,
    detail: ghAuth.exitCode === 0 ? "Authenticated" : "Not logged in — run `gh auth login`",
    required: true,
  });

  const omegaAuth = await runCommand("omega", ["auth", "status"], { timeoutMs: 15_000 });
  const omegaHasProvider =
    omegaAuth.exitCode === 0 &&
    !omegaAuth.stdout.includes("No model providers configured") &&
    !omegaAuth.stderr.includes("No model providers configured");
  checks.push({
    name: "Omega model provider",
    ok: omegaHasProvider,
    detail: omegaHasProvider
      ? "Configured"
      : "No model provider configured — run `omega setup` or `omega login <vendor> --api-key`",
    required: true,
  });

  const tirionVer = await runCommand("tirion", ["--version"], { timeoutMs: 10_000 });
  checks.push({
    name: "Tirion CLI installed",
    ok: tirionVer.exitCode === 0,
    detail: tirionVer.exitCode === 0 ? tirionVer.stdout.trim() : "Missing from PATH",
    required: true,
  });

  const tirionVortex = await runCommand("tirion", ["vortex", "status"], { timeoutMs: 15_000 });
  checks.push({
    name: "Tirion Vortex / SonarQube",
    ok: tirionVortex.exitCode === 0,
    detail:
      tirionVortex.exitCode === 0
        ? "Connected"
        : "Not connected yet — run `tirion` and `/config vortex` (or `tirion vortex`)",
    required: false,
  });

  const scanner = await runCommand(config.sonarScannerCmd, ["--version"], { timeoutMs: 10_000 });
  checks.push({
    name: `Sonar scanner (${config.sonarScannerCmd})`,
    ok: scanner.exitCode === 0,
    detail:
      scanner.exitCode === 0
        ? scanner.stdout.split(/\r?\n/)[0]?.trim() || "Installed"
        : "Not installed — install sonar-scanner CLI or set SONAR_SCANNER_CMD",
    required: true,
  });

  let failedRequired = 0;
  console.log("\n=== Tech Debt Night Crew — Track C Live Readiness Check ===\n");
  for (const check of checks) {
    const tag = check.ok ? "PASS" : check.required ? "FAIL" : "WARN";
    if (!check.ok && check.required) failedRequired += 1;
    console.log(`[${tag}] ${check.name.padEnd(32)} ${check.detail}`);
  }
  console.log("");

  if (failedRequired > 0) {
    console.log(`Result: ${failedRequired} required check(s) remaining before starting the 6-hour run.`);
    process.exit(1);
  }
  console.log("Result: All required checks passed! Ready for `npm run dry-run` and `npm run long-run`.");
}

main().catch((err) => {
  console.error("[doctor] Error:", err);
  process.exit(1);
});
