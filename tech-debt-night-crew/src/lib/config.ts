import fs from "node:fs";
import path from "node:path";
import type { WorkerConfig } from "../types.js";

let envLoaded = false;

function loadDotEnvIfPresent(): void {
  if (envLoaded) return;
  envLoaded = true;
  const envPath = path.resolve(process.cwd(), ".env");
  try {
    const raw = fs.readFileSync(envPath, "utf8");
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if (process.env[key] !== undefined && process.env[key] !== "") continue;
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  } catch {
    // No local .env present — rely on process environment.
  }
}

function parseNumberEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid numeric env ${name}="${raw}" (expected ${min}..${max})`);
  }
  return parsed;
}

function parseCommandEnv(raw: string | undefined, fallback: string[]): string[] {
  if (!raw || raw.trim() === "") return fallback;
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return fallback;
  return tokens;
}

function trimTrailingSlashes(raw: string): string {
  let end = raw.length;
  while (end > 0 && raw.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return end === raw.length ? raw : raw.slice(0, end);
}

export function loadWorkerConfig(overrides: Partial<WorkerConfig> = {}): WorkerConfig {
  loadDotEnvIfPresent();
  const targetRepoPath = path.resolve(
    overrides.targetRepoPath ?? process.env.TARGET_REPO_PATH ?? path.resolve(process.cwd(), "../sample-target-repo"),
  );
  const runsDir = path.resolve(overrides.runsDir ?? process.env.RUNS_DIR ?? path.resolve(process.cwd(), "runs"));
  const worktreesDir = path.resolve(
    overrides.worktreesDir ?? process.env.WORKTREES_DIR ?? path.join(runsDir, "worktrees"),
  );
  const verificationRaw = overrides.verificationPath ?? process.env.SONAR_VERIFICATION_PATH;
  const verificationPath: "cli_mcp" | "vortex" = verificationRaw === "vortex" ? "vortex" : "cli_mcp";

  const allowedRaw = process.env.ALLOWED_ORIGINS;
  const allowedOrigins =
    overrides.allowedOrigins ??
    (allowedRaw
      ? allowedRaw
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : [
          "http://localhost:3000",
          "http://127.0.0.1:3000",
          "http://localhost:4173",
          "http://127.0.0.1:4173",
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:8080",
          "http://127.0.0.1:8080",
        ]);

  return {
    targetRepoPath,
    worktreesDir,
    runsDir,
    baseBranch: overrides.baseBranch ?? process.env.BASE_BRANCH ?? "main",
    githubRepo: overrides.githubRepo ?? process.env.GITHUB_REPO ?? "",
    sonarUrl: trimTrailingSlashes(overrides.sonarUrl ?? process.env.SONARQUBE_URL ?? "https://sonarcloud.io"),
    sonarToken: overrides.sonarToken ?? process.env.SONARQUBE_TOKEN ?? "",
    sonarProjectKey: overrides.sonarProjectKey ?? process.env.SONARQUBE_PROJECT_KEY ?? "",
    sonarOrg: overrides.sonarOrg ?? process.env.SONARQUBE_ORG ?? "",
    sonarScannerCmd: overrides.sonarScannerCmd ?? process.env.SONAR_SCANNER_CMD ?? "sonar-scanner",
    verificationPath,
    testCommand: overrides.testCommand ?? parseCommandEnv(process.env.TEST_COMMAND, ["npm", "test"]),
    maxRunHours: overrides.maxRunHours ?? parseNumberEnv("MAX_RUN_HOURS", 6.5, 0.01, 24),
    maxRetries: overrides.maxRetries ?? Math.round(parseNumberEnv("MAX_RETRIES", 3, 1, 5)),
    maxTaskMinutes: overrides.maxTaskMinutes ?? parseNumberEnv("MAX_TASK_MINUTES", 20, 1, 120),
    pollIntervalSeconds:
      overrides.pollIntervalSeconds ?? parseNumberEnv("POLL_INTERVAL_SECONDS", 300, 5, 3600),
    budgetCapUsd: overrides.budgetCapUsd ?? parseNumberEnv("MODEL_SPEND_CEILING_USD", 20, 0.1, 500),
    tirionMaxModelRequests:
      overrides.tirionMaxModelRequests ?? Math.round(parseNumberEnv("TIRION_MAX_MODEL_REQUESTS", 24, 1, 100)),
    tirionTimeoutSeconds:
      overrides.tirionTimeoutSeconds ?? Math.round(parseNumberEnv("TIRION_TIMEOUT_SECONDS", 900, 30, 3600)),
    tirionProviderProfile:
      overrides.tirionProviderProfile ?? process.env.TIRION_PROVIDER_PROFILE ?? "",
    tirionModel: overrides.tirionModel ?? process.env.TIRION_MODEL ?? "",
    omegaModel: overrides.omegaModel ?? process.env.OMEGA_MODEL ?? "",
    statusServerPort: overrides.statusServerPort ?? Math.round(parseNumberEnv("PORT", 8787, 1, 65535)),
    allowedOrigins,
  };
}
