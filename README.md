# Tech Debt Night Crew

Autonomous overnight code-quality remediation system combining **Omega** (`@future-agi/omega-core`), headless **Tirion** CLI edits inside isolated git worktrees, and unchanged **SonarQube Cloud** quality gate verification — paired with a read-only **Mission Control** web dashboard that displays zero fabricated telemetry.

Built for the **WeMakeDevs × Sonar × Future AGI — Night Shift Hackathon** (17–23 Dec 2026).

---

## Architecture

This repository follows a strict separation between the autonomous CLI worker and the web dashboard:

```text
project-launchpad/
├── tech-debt-night-crew/       # Autonomous Node >=22.18 Omega + Tirion + SonarQube worker
│   ├── src/
│   │   ├── omegaRuntime.ts     # Real @future-agi/omega-core registry (5 agents, 5 tools)
│   │   ├── orchestrator.ts     # Durable 6+ hour loop, atomic checkpoints, SIGINT/SIGTERM recovery
│   │   ├── statusServer.ts     # Read-only HTTP feed (0.0.0.0:$PORT: /health, /run-state, /logs, /report)
│   │   ├── agents/             # scout, planner, tirionWorker, verifier, reporter
│   │   └── lib/                # config, exec, git worktrees, checkpoint, idempotency, logger, sonarqube, github
│   └── test/                   # Node test suite (checkpoints, risk policy, Omega crew, redaction, worktrees)
├── sample-target-repo/         # Real TypeScript sample target repo seeded with safe SonarQube findings
└── src/                        # Read-only TanStack Start Mission Control dashboard (zero mock/demo data)
```

### Agent Roles (Omega)
1. **Scout (`scout`)** — Read-only SonarQube Cloud query for open issues, project measures, and base-branch gate status.
2. **Planner (`planner`)** — Deterministic policy filter excluding `auth`, `payment`, `billing`, `infra`, `secret`, `migration`, and `.env` paths. Assigns deterministic task IDs and selects one safe issue per cycle.
3. **Tirion Worker (`worker`)** — Creates an isolated `night-shift/*` git worktree branch and invokes `tirion -C <worktree> --mode build --access workspace --format result-json --prompt ...` without touching `main`.
4. **Verifier (`verifier`)** — Runs the target repository test suite inside the worktree, runs SonarQube analysis against the fix branch, and checks the unchanged quality gate.
5. **Reporter (`reporter`)** — Commits/pushes only passing branches, checks GitHub idempotently before creating a review-only PR (`auto-merge` disabled), escalates retry failures honestly, and writes `runs/morning-report.md` and `runs/run-summary.json`.

---

## Prerequisites

- **Node.js** `>= 22.18.0` (verified on `v26.12.1`)
- **Git** and **GitHub CLI** (`gh auth login` with minimal branch-scoped permissions)
- **Tirion CLI** (`tirion`) authenticated with a model provider and connected to SonarQube Cloud via `tirion vortex` / `/config vortex`
- **Omega CLI** (`@future-agi/omega`) authenticated via `omega setup` or `omega login <vendor> --api-key`
- **SonarQube Cloud** public project + `sonar-scanner` (or `SONAR_SCANNER_CMD`)
- **Bun** (for the root web dashboard) or `npm`

---

## Quick Start

### 1. Configure & Verify the Target Repository
```bash
cd sample-target-repo
npm install
npm test
npm run build
```
Update `sample-target-repo/sonar-project.properties` with your real SonarQube Cloud `sonar.projectKey` and `sonar.organization`.

### 2. Configure & Start the Autonomous Worker
```bash
cd tech-debt-night-crew
npm install
cp .env.example .env
# Populate TARGET_REPO_PATH, GITHUB_REPO, SONARQUBE_TOKEN, SONARQUBE_PROJECT_KEY, SONARQUBE_ORG, and model keys.
# Never commit .env.

npm run typecheck
npm test

# Single-task dry run verification:
npm run dry-run

# Terminal 1 — read-only live status server (default http://127.0.0.1:8787):
npm run status-server

# Terminal 2 — durable 6+ hour unattended run:
npm run long-run
```

### 3. Launch the Read-Only Mission Control Dashboard
```bash
# From repository root
bun install
bun run dev
```
Open `/overview` (or configure a custom runner feed URL under `/settings`). When no worker is running, the dashboard displays an honest offline/empty state with zero fabricated metrics.

---

## Pull-the-Plug Crash Recovery Protocol

1. Start `npm run long-run` against a real target repository and confirm checkpoints are writing atomically to `runs/checkpoint.json` and `runs/run-state.json`.
2. Terminate the running worker process mid-task (`Stop-Process -Id <PID> -Force` on Windows or `kill -9 <PID>` on macOS/Linux).
3. Restart with `npm run long-run`.
4. Verify `runs/night-shift.log` records a `RECOVERY` event, resumes from the saved checkpoint step, skips already-completed idempotency keys, and opens zero duplicate pull requests.

---

## Security & Operational Safety Model

- **Zero Secrets in Repo or Browser:** Credentials stay strictly in `tech-debt-night-crew/.env` on the worker host. `NightShiftLogger` scrubs `ghp_`, `github_pat_`, `sk-`, `sqp_`, and `Bearer` tokens automatically.
- **No Direct Writes to `main`:** `src/lib/git.ts` refuses commits/pushes to `main`/`master`/base branch; every fix runs inside an isolated git worktree under `runs/worktrees/`.
- **No Weakened Quality Gates:** SonarQube Cloud's default/event quality gate is queried as-is; failing tasks escalate to **Needs Human Review** after `MAX_RETRIES`.
- **Safe Command Execution:** Child processes run via `execFile` without shell string interpolation.
- **Read-Only Telemetry Server:** `statusServer.ts` only accepts `GET` / `OPTIONS`, binds `127.0.0.1:$PORT` by default (refusing non-loopback `HOST` binds unless `STATUS_SERVER_TOKEN` is set for Bearer authentication), enforces allowlisted CORS origins, and serves fixed artifact paths only.

---

## Artifacts Produced Under `tech-debt-night-crew/runs/`

- `checkpoint.json` — Atomic durable orchestrator state
- `run-state.json` — Read-only snapshot served by `GET /run-state`
- `night-shift.log` — Append-only ISO-8601 JSONL execution and recovery audit log
- `morning-report.md` — Honest summary of opened PRs, escalations, and skipped protected paths
- `run-summary.json` — Machine-readable summary manifest
- `test-results/<taskId>.log` — Raw test output per remediation task
- `tirion-results/<sessionId>.json` — Machine-readable Tirion execution summary

---

## AI Tools Disclosure

- **Tirion (Sonar)** — Primary coding agent configured for automated repository remediation and Vortex/SonarQube verification.
- **Omega (Future AGI)** — Multi-agent orchestration framework (`@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory`).
- **Google Antigravity / Lovable** — Assisted with initial project scaffolding, architecture refactoring, read-only dashboard engineering, tests, and documentation review.

---

## License

Released under the [MIT License](LICENSE).
