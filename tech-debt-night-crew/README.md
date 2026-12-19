# Tech Debt Night Crew

Night Shift hackathon entry (WeMakeDevs x Sonar x Future AGI). An
Omega-run agent crew that finds real SonarQube findings in this
repository, fixes the safe ones through Tirion, verifies every change
with tests and a fresh SonarQube analysis, and opens a reviewable pull
request - only when the quality gate passes. Nothing is ever auto-merged.

## What this does, in one loop

Repository Scout -> Planner -> Tirion Worker -> Verifier -> gate passes? ->
Open PR, or retry up to 3 times, then escalate to "needs human review".

## Setup

```bash
npm install
cp .env.example .env   # fill in your own tokens - never commit this file
```

Requires Node.js 22.18+. Requires Tirion installed and signed in to a
model provider (`tirion` on your PATH). Requires a SonarQube Cloud
project already imported from this repo (see `SONARQUBE_PROJECT_KEY` in
`.env`).

## SonarQube connection: which path this project uses

This project reads SonarQube Cloud over its free, public REST API
(`src/lib/sonarqube.ts`) plus the `sonar analyze` CLI command to trigger
analysis. It does not assume a Vortex subscription - Vortex's agentic
analysis/context features require a paid SonarQube Cloud Team or
Enterprise plan. If your account does have Vortex access, you can point
Tirion at `/config vortex` instead; only `src/lib/sonarqube.ts` should
need to change.

## Running it

```bash
npm run dry-run     # one task, end to end - Phase 15's milestone
npm run long-run    # the real 6+ hour unattended run - Phase 23
```

To rehearse or demonstrate the pull-the-plug test: start `long-run`, kill
the process (Ctrl+C or `kill -9 <pid>`) mid-task, then run `long-run`
again. It resumes from `runs/checkpoint.json` and will not reopen a PR
that `runs/night-shift.log` already shows as completed.

## Omega wiring - read this before the long run

`src/orchestrator.ts` holds the full pipeline logic and is written to be
Omega-agnostic (plain Node/TypeScript). How you hand its loop to Omega's
own long-running/scheduled-agent runtime depends on the exact scaffold
`omega init` generates on your machine. See `OMEGA_INTEGRATION.md` and
Omega's own Cookbook Recipe 39 (crash-safe workflow), Recipe 41 (nightly
scheduled agent) and Recipe 46 (planner/solver/verifier team) for the
exact call shapes, then wire this file's loop into that scaffold.
Everything else here (checkpointing, idempotency, logging, SonarQube,
Tirion, GitHub) is already real, runnable code.

## Safety

- Never auto-merges or auto-deploys; every change lands as a PR for human
  review.
- Branch-scoped tokens only (`.env.example`); nothing is committed to
  `main` directly by an agent.
- Bounded retries (`MAX_RETRIES`, default 3) and a per-run time ceiling
  (`MAX_RUN_HOURS`); a task that still fails after retries is marked
  "needs human review", never forced through.
- `runs/` is intentionally not gitignored - it is this project's required
  submission evidence (the 6-hour log and morning report).

## Known limitations

- Omega's exact API surface (`runAgent`, `tool`, `runSocietyTree` and
  their parameter shapes) was confirmed to exist but not fully pinned
  down in research - see "Omega wiring" above.
- SonarQube issue/quality-gate field names follow SonarQube's
  long-standing REST conventions; re-check them against your project
  once you have a live SonarQube Cloud connection.
- Other AI tools used: _(list any here - Tirion must stay the primary
  one per the event rules)_.
