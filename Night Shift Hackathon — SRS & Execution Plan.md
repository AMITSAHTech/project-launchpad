# Night Shift Hackathon — SRS & Execution Plan

### Tech Debt Night Crew — Autonomous Overnight Code-Quality Remediation Crew

*WeMakeDevs × Sonar × Future AGI · Build window: Thu 17 Dec 2026, 12:01 AM IST → Wed 23 Dec 2026, 11:59 PM IST · Prepared Fri 18 Dec 2026, 12:36 PM IST (Day 2 of 7) · Solo participant*

This document was researched against the live official pages (wemakedevs.org/hackathons/nightshift and its rules/schedule/resources sub-pages), the Omega GitHub repository and Future AGI’s own docs/blog, and Sonar’s SonarQube CLI and Vortex documentation, all checked on 18 December 2026. Facts are kept separate from this document’s own recommendations; anything not confirmed on an official page is flagged as an assumption or risk rather than stated as a rule.

A day-by-day **28-phase execution plan** for the time you have left is in the **Phase Plan** tab of this doc.

---

## 1. Introduction

### 1.1 Purpose

This SRS defines what you will build for Night Shift: a small, autonomous multi-agent “crew” that finds real SonarQube findings in a codebase, fixes the safe ones through Tirion, verifies the fix, and opens a reviewable pull request — running unattended for 6+ continuous hours and surviving a forced restart without redoing finished work.

### 1.2 Scope

**In scope:** one project, “Tech Debt Night Crew” — the organizer’s own recommended starting point and the closest match to their “Best” integration example (Omega hands every change to Tirion; nothing merges until SonarQube’s gate passes). **Out of scope:** multi-repository support, auto-merge/auto-deploy, production codebases, or any workflow needing more than one language or a large UI — the organizer explicitly says to prioritize reliability and proof over adding many agents or a large UI.

### 1.3 Definitions

| Term | Meaning in this document |
| --- | --- |
| Tirion | Sonar’s coding agent (desktop + CLI), the mandatory primary tool used to write/modify code |
| Omega | Future AGI’s open-source (Apache-2.0) multi-agent orchestration framework; mandatory runtime for the agent team |
| Vortex | Sonar’s SonarQube-Cloud-aware context/analysis layer inside Tirion; **requires a paid SonarQube Cloud Team (annual) or Enterprise subscription** — see §2.5 and §10 |
| SonarQube CLI / MCP server | The free alternative path to read issues and quality-gate status without a Vortex subscription |
| Quality gate | SonarQube’s pass/fail release decision for a branch; the event’s own gate must pass on `main` and must not be weakened |
| Pull-the-plug test | Killing the running process mid-task and showing it resumes from its last checkpoint without repeating finished work |
| Run / task ID | Stable identifiers used to correlate checkpoints, retries, logs and idempotent external actions |

### 1.4 References (checked 18 Dec 2026)

1. Night Shift overview — wemakedevs.org/hackathons/nightshift
2. Official rules — wemakedevs.org/hackathons/nightshift/rules
3. Official schedule — wemakedevs.org/hackathons/nightshift/schedule
4. Resources page — wemakedevs.org/hackathons/nightshift/resources
5. Omega repository & README — github.com/future-agi/omega
6. Omega getting-started tutorial — futureagi.com/blog/omega-getting-started-tutorial-keyless-agent-team
7. Future AGI open-source hub — futureagi.com/open-source
8. Tirion docs — tirioncode.com/docs
9. SonarQube CLI docs & Vortex pages — docs.sonarsource.com/sonarqube-cli, docs.sonarsource.com/agent-centric-development-cycle
10. SonarQube Cloud GitHub integration — docs.sonarsource.com/sonarqube-cloud/getting-started/github
11. SonarQube Cloud Vortex subscription requirements — docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/ai-features/sonar-vortex
12. WeMakeDevs Code of Conduct — wemakedevs.org/coc

### 1.5 Document Map

§2 overall description · §3 functional requirements (FR-1…FR-14) · §4 external interfaces · §5 non-functional requirements · §6 architecture · §7 data/log schemas · §8 technology stack (researched) · §9 acceptance criteria vs. the scorecard · §10 risks · §11 assumptions log · §12 appendix.

---

## 2. Overall Description

### 2.1 Product Perspective

The system is a standalone, locally-run (or self-hosted) agent crew, not a SaaS product. It sits between three mandatory external systems: **GitHub** (hosts the public target repository), **SonarQube Cloud** (analyzes the repository and computes the quality gate), and **a model provider** (supplies the LLM calls Tirion and Omega make). Tirion is the *code-writing* layer; Omega is the *orchestration/runtime* layer that drives Tirion, schedules work, persists state and recovers from crashes; SonarQube Cloud is the *verification* layer that gates every change.

### 2.2 Product Functions (summary)

1. Bootstrap a public repo + SonarQube Cloud project during the event window.
2. Scout the repository for genuine SonarQube issues, failing tests, or flaky tests.
3. Plan and select one safe, bounded fix at a time.
4. Delegate the fix to Tirion in headless (`--prompt`) mode on an isolated branch.
5. Verify the fix with tests + a fresh SonarQube analysis + the quality gate.
6. Retry (bounded) or open a reviewable PR.
7. Persist durable checkpoints after every step; use idempotency keys for every external write.
8. Run unattended for 6+ continuous hours with a timestamped, append-only log.
9. Resume correctly after a forced kill (pull-the-plug test).
10. Produce a human-readable morning report.

### 2.3 User Characteristics

- **You (solo builder / operator):** sets up the system, starts the long run, does not intervene during it, reviews the morning report and PRs afterward.
- **Judges:** read the README, watch the ≤3-minute demo, may inspect the public repo, SonarQube project and log, and may personally run the pull-the-plug test on finalist projects.
- **“Future reviewing developer” (the persona the system is built for):** a teammate who wakes up, reads the morning report, and decides what to merge.

### 2.4 Constraints (from the official rules — non-negotiable)

- Code, agents and the SonarQube project must be **created during** the hacking window (17–23 Dec); only planning/tool installation was allowed before.
- Must be built **primarily with Tirion**; other AI coding tools are allowed but must be disclosed and secondary.
- Agents **must run on Omega**.
- Repository must be **public**, carry an **open-source license**, have a useful **README**, and contain **no committed secrets**.
- The **main branch must pass the event’s SonarQube quality gate**, and the gate itself must not be changed or weakened.
- **6+ continuous unattended hours** during the event, evidenced by timestamps.
- Demo video **≤3 minutes**, must show Tirion, the agents running, and the pull-the-plug test.
- No employer code, data or secrets.
- Faked logs, staged demos or a recycled prior project → disqualification.

### 2.5 Assumptions and Dependencies

- You have (or will get) an API key/credits for a model provider, or a local model (Ollama/LM Studio) with enough hardware to sustain 6+ hours of inference.
- Node.js **22.18+** is installed (Omega’s stated minimum).
- **Vortex risk (important, verified in research):** Sonar’s own documentation states Vortex’s agentic analysis/context features require a **paid SonarQube Cloud Team (annual) or Enterprise subscription** — not part of the free public-project tier. The hackathon guide’s `/config vortex` instruction may therefore hit a paywall on a personal free-tier account. §8.2 and §10 give you a free fallback (SonarQube CLI / local SonarQube MCP server) that still satisfies the actual rule (the quality gate must pass; Tirion must be the main tool) without needing the paid Vortex layer. **Verify your own SonarQube Cloud plan in Phase 4**, and ask organizers in Discord if unsure whether a trial Vortex entitlement is offered for the event.
- SonarQube Cloud’s standard analysis (import, auto-analyze `main`, quality gate, PR decoration) **is free for public repositories** — this part is not at risk.
- A stable internet connection and a machine that can stay on for 6+ hours unattended (or a small cloud VM) are available.

---

## 3. System Features (Functional Requirements)

Each requirement maps to the agent role(s) in §6 responsible for it, and to the judging criterion it serves (§9).

**FR-1 — Repository & SonarQube Bootstrap.** At event start, create a new public GitHub repository with an open-source license and README, then create/import a matching SonarQube Cloud project with the correct main branch analyzed. *Owner: you, manually, once — not an agent task.*

**FR-2 — Repository Scout Agent.** Reads the target repository’s current SonarQube issues, open quality-gate status, and test results, and produces a structured list of candidate work items (issue key, file, rule, severity, short description).

**FR-3 — Planner / Prioritizer Agent.** Ranks candidate items by a fixed, inspectable policy (prefer low-blast-radius single-file bugs/code smells over vulnerabilities for a first safe pass; skip anything touching auth/payment/infra), selects exactly one bounded task per cycle, and records task ID, scope, acceptance criteria and risk tier.

**FR-4 — Tirion Coding Worker Integration.** Invokes Tirion **headlessly** (`tirion --prompt "..."`) on an isolated branch or git worktree, passing the selected issue, its location and acceptance criteria, and captures Tirion’s diff/summary and exit status.

**FR-5 — Verifier Agent.** Runs the project’s test suite, triggers a fresh SonarQube analysis of the branch, and reads back the updated issue list and quality-gate result — via Vortex if licensed, otherwise via the free SonarQube CLI/MCP path (§8.2).

**FR-6 — Decision / Retry Controller.** On verification failure, sends the actionable findings back to the Tirion worker up to a **fixed retry budget** (recommend 2–3 attempts); on repeated failure, marks the task “needs human review” rather than forcing a pass; on success, opens (never auto-merges) a pull request.

**FR-7 — Durable State & Checkpointing.** After every completed step, persists the run’s current state (run ID, task ID, step index, last checkpoint) to a store that survives process death.

**FR-8 — Idempotent External Actions.** Every external side effect (PR, comment, issue update) carries a stable idempotency key derived from the run/task ID; the system checks whether the action already happened before repeating it.

**FR-9 — Crash Recovery / Resume.** On restart, reloads the last checkpoint, reconstructs the same agents/tools/model configuration, and continues from the next unfinished step — never redoing a completed, externally-visible action.

**FR-10 — Scheduling & Orchestration.** Runs as a long-lived (6+ hour) process with a bounded number of concurrent tasks, a per-task timeout, a global stop condition, and no step that blocks on human input.

**FR-11 — Logging & Evidence Trail.** Writes an append-only, ISO-8601-timestamped log of every agent action to a `runs/` folder, plus `run-summary.json`, raw test output, and SonarQube analysis links — never edited or reconstructed afterward.

**FR-12 — Morning Report Generation.** Produces a short human-readable report: what completed (with links), what checks ran and their result, what was retried or skipped, and a clearly labeled “Needs human review” section.

**FR-13 — Human-Review Boundary / Safety Guardrails.** Never auto-merges, auto-deploys, deletes resources, or performs an irreversible action; uses least-privilege, branch-scoped tokens; never commits secrets; uses only synthetic or explicitly-permitted sample data.

**FR-14 — Demo Capture Support.** Exposes simple entry points — start a normal task, start the long run, kill and resume — so the required 3-minute demo can show Tirion, Omega’s agents, and the pull-the-plug test without manual screen-juggling.

---

## 4. External Interface Requirements

**4.1 User Interface** — CLI-only is sufficient and recommended; the organizer explicitly values reliability and proof over a large UI.

**4.2 Hardware** — Your own development machine or a small always-on VM; no special hardware unless you choose a local model requiring a GPU.

**4.3 Software Interfaces**

| Interface | Direction | Detail |
| --- | --- | --- |
| Tirion CLI | Omega → Tirion | `tirion --prompt "<task>"` non-interactive invocation; JSON output / exit codes per Tirion’s automation docs |
| Omega packages | internal | `@future-agi/omega` (CLI), `@future-agi/omega-core`, `@future-agi/omega-sdk`, `@future-agi/omega-memory` (Node.js ≥22.18) |
| SonarQube Cloud API / CLI / MCP | Verifier ↔ SonarQube | Quality-gate + issues read via Vortex (if licensed) or the free `sonar` CLI / local SonarQube MCP server |
| GitHub | Scout, Reporter | Repository read (issues, PR status) and write (branch push, PR creation) via a scoped token or GitHub App |
| Model provider API | Tirion, Omega agents | Hosted (Anthropic/OpenAI/etc.) or local (Ollama/LM Studio) |

**4.4 Communication** — All interfaces are HTTPS/API-based; no public inbound endpoints are required, since the system is a batch/long-running process rather than a server — this simplifies the “safe autonomous design” requirement.

## 5. Non-Functional Requirements

| Category | Requirement |
| --- | --- |
| Reliability | ≥6 continuous hours unattended; zero duplicate external side effects after a forced restart |
| Security | No secrets in repo/logs/demo; least-privilege, branch-scoped tokens; read-only discovery by default |
| Performance / Cost | Bounded retries (≤3 per task), per-task timeout, concurrency cap, and a model-spend ceiling you set yourself |
| Auditability | Append-only, ISO-8601 timestamped logs; no edited or back-filled entries |
| Maintainability | Each agent has one clear responsibility (§6); logs are human-readable, not just machine-readable |
| Portability | Tirion ships for Windows/macOS/Linux; keep setup scripts shell-agnostic where practical |
| Compliance | WeMakeDevs Code of Conduct; a real OSI license (MIT/Apache-2.0); no employer material |

## 6. Recommended System Architecture

A single linear pipeline, run repeatedly inside one long Omega orchestration, matches both the organizer’s own recommended pattern and the “Best” integration tier on the scorecard:

`Schedule/Trigger → Repository Scout → Planner/Prioritizer → Tirion Worker → Verifier → Decision/Retry → Morning Report`

*Diagram: The crew only opens a PR after the quality gate passes (agent pipeline · 4 steps, 1 gate, bounded retry)*

On a gate failure, the Verifier’s findings go back to the Tirion Worker for up to three bounded retries; after that, the task is marked “needs human review” rather than forced through.

| Agent / service | Responsibility | Must persist |
| --- | --- | --- |
| Orchestrator | Starts runs, enforces timeouts/concurrency, drives the loop | Run ID, status, current checkpoint |
| Scout | Reads repo state, SonarQube issues, tests | Source snapshot hash, discovered items |
| Planner | Ranks/selects one task, defines acceptance criteria | Task ID, plan, attempt count |
| Tirion worker | Headless Tirion invocation on branch/worktree | Session ref, branch/commit, diff |
| Verifier | Tests + SonarQube analysis + gate read | Test output, analysis ref, gate status |
| Reporter | Morning report with links and honest failures | Report path, evidence refs |

Implement this using Omega’s own confirmed building blocks: single-step agents via `runAgent` + `tool` (exports of `@future-agi/omega-core`), or a coordinated team via `runSocietyTree` for multi-role work (Scout/Planner/Verifier). For the exact checkpoint and idempotency API, follow Omega’s own Cookbook **Recipe 39 (save progress and recover from a crash)** and its **“resume after a crash” how-to guide** rather than improvising — this research pass confirmed the `@future-agi/omega-memory` package exists as Omega’s durable-store building block, but did not confirm the exact class/function names for checkpoint storage, so treat Recipe 39 as the source of truth for that detail, not this document.

---

## 7. Data Requirements

### 7.1 Run Log Schema

Recommended; the organizer does not prescribe a strict format.

| Field | Example / purpose |
| --- | --- |
| timestamp | ISO-8601 with timezone, e.g. 2026-12-21T02:14:23+05:30 |
| run\_id / task\_id | stable IDs correlating retries, checkpoints, output |
| agent / action | which agent, what it attempted |
| input / result | short description, status, artifact links |
| verification | tests run, SonarQube analysis ref, gate status |
| recovery\_event | stop/restart time, last checkpoint, resumed step |
| human\_intervention | none for the claimed 6-hour window; otherwise recorded honestly |

### 7.2 Suggested runs/ Folder

```
runs/
  night-shift.log
  run-summary.json
  test-results/
  sonar-analysis-links.md
  recovery-test.log
```

### 7.3 Checkpoint Data Model

Conceptual only; verify the exact API against Omega’s own Recipe 39. Needed fields: run\_id, current\_step, completed\_steps (each with its idempotency key and result reference), and last\_checkpoint\_at, written atomically (temp file plus rename, or an equivalent transactional write) so a crash mid-write never corrupts the previous good checkpoint.

---

## 8. Technology Stack (Researched)

### 8.1 Mandatory core (not a choice)

| Component | Role | Key facts confirmed in this research pass |
| --- | --- | --- |
| Tirion (Sonar) | Primary coding agent | Desktop and terminal app, Windows/macOS/Linux; non-interactive --prompt mode per official automation docs; installed via the official curl/PowerShell script |
| Omega (Future AGI) | Multi-agent orchestration runtime | Open-source, Apache-2.0; current GA line v1.0.1; Node.js 22.18 or later; install npm i -g @future-agi/omega then omega setup / omega init; core packages @future-agi/omega-core, @future-agi/omega-sdk, @future-agi/omega-memory; a Python client (omega-client on PyPI) also exists, but the event’s own starter path is the Node/npm one above; do not install anything from an @omega scope |
| SonarQube Cloud | Code-quality verification | Free for public-project analysis; connect via the official GitHub App, import the repo, auto-analyze main; default quality gate is Sonar way; gate status appears as a GitHub check and can decorate PRs |
| GitHub | Source of truth, public evidence | Public repo, OSI license, README, no secrets; GitHub Actions optional for CI-triggered analysis |

### 8.2 Important risk uncovered in research: Vortex licensing

Sonar’s own SonarQube Cloud documentation states that Vortex’s agentic analysis and context features require a paid Team (annual) or Enterprise subscription, not the free public-project tier the hackathon says is free. The hackathon guide’s /config vortex instruction may therefore hit a plan you don’t have. Two realistic paths:

1. Ask the organizers in Discord whether a trial or complimentary Vortex entitlement is provided for Night Shift participants. If so, use it for the cleanest, highest integration tier.
2. Free fallback, recommended default: use the standalone SonarQube CLI (the sonar install script) and/or a locally-run SonarQube MCP server, both of which work without a Vortex subscription, so your Verifier agent can read issues and the quality-gate status. This still satisfies every rule, since the rules require the quality gate to pass and Tirion to be the main coding tool, not the paid Vortex tier by name. State this choice transparently in your README.

### 8.3 Recommended language and runtime

TypeScript on Node.js 22.18 or later, matching the event’s own published starter commands exactly. This is the path with the most first-party examples (the 60-recipe Cookbook; recipes 39, 41, 45, 46 and 52) and the lowest risk of hitting undocumented edges this week. Python is also supported (omega-client on PyPI) if you’re materially faster in Python, but that is a less-trodden path for this specific event.

### 8.4 Model provider

| Option | Trade-off for a 6-hour unattended run |
| --- | --- |
| Hosted API (Anthropic, OpenAI, etc.) | Reliable, fast, no local hardware needed; set a hard spend ceiling, since an unattended 6-hour loop with no budget cap is a real cost and reliability risk |
| Local (Ollama / LM Studio) | Free to run, no external dependency during the long run; needs a capable GPU/CPU and enough headroom for 6+ hours; weaker code-fix quality than frontier hosted models, which may hurt your fix-success-rate and retry budget |

Given the scoring weight on both tools working together and a trustworthy result, a hosted model with an explicit per-run token or cost cap is the safer default for a solo entrant; fall back to local only if budget is the binding constraint.

### 8.5 Supporting tools

- Git, a code editor or terminal of your choice.
- The target repository’s own native test runner (Vitest or Jest for a TypeScript sample app, pytest for Python). Pick a sample app you already know, not a new stack, to save debugging time this week.
- Omega’s own Cookbook recipes 39, 41, 45, 46 and 52 are the organizer’s own pointers to the exact patterns you need (crash-safe workflow, nightly scheduling, handoff and triage, planner-solver-verifier, CLI-worker supervision). Read these before designing your own agent code rather than reinventing them.

---

## 9. Acceptance Criteria (mapped to the published scorecard, 100 points)

| Criterion | Points | Judge | What satisfies it here |
| --- | --- | --- | --- |
| Use of Tirion + SonarQube | 25 | Sonar | Tirion is the visible, primary coding tool (FR-4); genuine SonarQube findings are found and fixed (FR-2, FR-5); main passes the real, unweakened gate |
| Use of Omega | 25 | Future AGI | Clear agent roles and handoffs (Section 6); durable checkpoints (FR-7); a 6+ hour unattended run with a readable log (FR-10, FR-11) showing no repeated finished work after restart (FR-9) |
| How well the tools work together | 20 | Sonar + Future AGI | Omega reads SonarQube results and decides what to fix, hands the change to Tirion, and waits for the SonarQube gate before opening a PR (FR-5, FR-6): the official tie-breaker |
| Would a real team leave this running? | 20 | WeMakeDevs | A genuine, safe, bounded chore (FR-3, FR-13); an honest morning report (FR-12) a teammate could actually trust |
| Demo video | 10 | WeMakeDevs | 3 minutes or less, shows Tirion, Omega’s agents, and a real pull-the-plug test (FR-14) |

---

## 10. Risks and Mitigations

| # | Risk | Likelihood | Mitigation |
| --- | --- | --- | --- |
| R1 | Vortex requires a paid plan you don’t have | Medium to High | Use the free SonarQube CLI/MCP path (Section 8.2); ask organizers about trial access |
| R2 | Unattended run burns model budget or hits a provider rate limit mid-run | Medium | Hard per-run cost/token ceiling; graceful backoff and bounded retries (FR-6, FR-10); log a provider outage as a real, honest failure, never hidden |
| R3 | A fix the agent writes actually breaks the gate or tests | Medium | Verifier (FR-5) never lets a task succeed without a fresh, real check; bounded retries, then escalate to needs-human-review (FR-6) rather than forcing a pass |
| R4 | Checkpointing without idempotency causes duplicate PRs/comments on resume | Medium | FR-8 is a hard requirement, not optional; test it explicitly before the long run |
| R5 | Solo plus a 6-day window with one day already elapsed means time pressure | High right now | The Phase Plan tab compresses Day-1 tasks into today and keeps the long run and its rehearsal first on the critical path |
| R6 | Repository is too trivial, manufacturing an easy gate pass | Low to Medium if not careful | Use a real sample app with genuine, non-trivial code (Section 2.5); never exclude meaningful source to force a pass |
| R7 | Staged or incomplete pull-the-plug evidence | Low if planned | FR-14 requires a real mid-task kill, captured on video and in the log, never a simulated slide |

---

## 11. Assumptions Log

The official pages reviewed do not specify a mandatory number of agents, a mandatory programming language, a mandatory log schema, a numeric quality-gate score beyond pass, a fixed kickoff or workshop time, or a detailed prize-payout process. Everything in Sections 7 and 8 beyond the mandatory core (8.1) is this document’s own recommendation, not an organizer requirement. For anything genuinely ambiguous, ask in the WeMakeDevs Discord or contact@wemakedevs.org.

---

## 12. Appendix: Full Source List

All items from Section 1.4, plus: SonarQube Cloud GitHub integration setup (docs.sonarsource.com/sonarqube-cloud/getting-started/github); Sonar Vortex subscription requirements (docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/ai-features/sonar-vortex); the Omega Cookbook (github.com/future-agi/omega, examples/cookbook); and the WeMakeDevs Code of Conduct (wemakedevs.org/coc). All URLs were checked on 18 December 2026; treat anything that appears to have changed since then as current over this document.

# Phase Plan — Tech Debt Night Crew (28 Phases)

Starting point: today, Friday 18 December 2026, about 12:30 PM IST — Day 2 of 7. The event’s Day 1 (17 Dec) is already gone, so Phases 1 to 6 below compress what the official schedule spreads across Day 1 into today. Submissions close Wednesday 23 December, 11:59 PM IST. All times are IST.

---

## Day 2 — Fri 18 Dec (today): Bootstrap and Tool Connection

**Phase 1 — Rapid Orientation and Catch-Up Triage** (about 30 min) Objective: lock your one project choice so you don’t lose time deliberating. Tasks: commit to Tech Debt Night Crew; pick your target sample repo (Phase 6); re-read the official rules once more end to end. Exit: a one-paragraph problem statement you could say out loud in 10 seconds.

**Phase 2 — Tooling Installation and Environment Verification** (about 45 min) Tasks: install or verify Git, Node.js 22.18+, npm; install Tirion via the official installer; confirm node -v, npm -v and the Tirion CLI all run. Exit: all commands succeed in a fresh terminal.

**Phase 3 — Create the Public GitHub Repository** (about 20 min) Tasks: new public repo; add a real OSI license (MIT or Apache-2.0); add a README stub; confirm no secrets exist anywhere. Exit: repo is live, public, licensed. Maps to FR-1.

**Phase 4 — SonarQube Cloud Project Setup** (about 30 min) Tasks: sign in to SonarQube Cloud with GitHub; import this one repository; confirm main is set to auto-analyze; check your plan tier now (Free vs Team/Enterprise), which answers the Vortex question from SRS Section 8.2 before you waste time on it tonight. Exit: SonarQube Cloud shows a project page for your repo. Maps to FR-1, R1.

**Phase 5 — License, README Skeleton, Secret Hygiene** (about 20 min) Tasks: write the README skeleton (problem, architecture, how Tirion/Omega/SonarQube connect, setup, how to run the 6-hour test and the recovery test); add a .gitignore and .env.example; never commit real credentials. Exit: README skeleton committed; .env pattern ignored.

**Phase 6 — Target Codebase Selection and Seeding** (about 45 min) Tasks: choose a sample or fork app in a stack you already know well; keep scope narrow, one language, one repo; commit enough real code that SonarQube has something non-trivial to analyze; push and confirm the first analysis completes. Exit: first SonarQube analysis of main completes and shows a quality-gate status, pass or fail. Maps to R6.

**Phase 7 — Install Tirion and Connect to the Workspace** (about 30 min) Tasks: launch Tirion in the project folder; choose a model provider (Section 8.4); confirm Tirion can read and edit the workspace interactively once. Exit: a trivial interactive Tirion edit works end to end.

**Phase 8 — Connect Tirion to SonarQube, Vortex or Free Fallback** (about 45 to 60 min) Tasks: if Phase 4 confirmed a Team/Enterprise plan, or organizers confirm trial access, run /config vortex and verify it; otherwise set up the free SonarQube CLI and/or a local SonarQube MCP server, and confirm your Verifier agent can fetch issues and gate status through it. Exit: you can list at least one real SonarQube issue from your terminal, and you’ve written one sentence in the README about which path you used and why. Maps to FR-5, R1.

---

## Day 3 — Sat 19 Dec: Build the Agent Crew

**Phase 9 — Install and Scaffold Omega, Model Provider Setup** (about 45 min) Tasks: npm i -g @future-agi/omega, omega setup, omega init my-night-shift, npm install @future-agi/omega-core @future-agi/omega-sdk @future-agi/omega-memory; wire your model provider credentials; set your hard spend or token ceiling now (R2). Exit: the omega CLI runs; a hello-world agent completes one scripted loop.

**Phase 10 — Define Agent Roles, Contracts and Message Schemas** (about 45 min) Tasks: write down each of the six roles from SRS Section 6 (Orchestrator, Scout, Planner, Tirion worker, Verifier, Reporter), what each one persists, and the exact shape of the data handed between them (task object, diff object, verification result object). Exit: a one-page internal spec you can code directly against, which prevents redesigning mid-build later in the week.

**Phase 11 — Build the Repository Scout Agent** (about 2 hours) Tasks: implement reading SonarQube issues and gate status plus test status into a structured candidate list (FR-2). Exit: running the Scout alone prints a real list of at least one genuine issue from your repo.

**Phase 12 — Build the Planner / Prioritizer Agent** (about 1.5 hours) Tasks: implement the ranking policy and single-task selection with acceptance criteria (FR-3). Exit: given the Scout’s output, the Planner deterministically picks one safe task and writes out its scope and risk tier.

**Phase 13 — Build the Tirion Worker Bridge** (about 2 to 3 hours, may spill into Day 4) Tasks: implement the headless tirion --prompt invocation on an isolated branch or worktree per task (FR-4); capture its diff and exit status. Exit: given one Planner task, the bridge produces a real branch with a real code change.

---

## Day 4 — Sun 20 Dec: Close the Loop and Harden

**Phase 14 — Build the Verifier Agent** (about 2 hours)\
Tasks: run tests plus a fresh SonarQube analysis plus read the gate, via your Phase 8 path (FR-5).\
Exit: the Verifier correctly reports pass or fail on a real branch.

**Phase 15 — First End-to-End Single-Task Dry Run (Milestone)** (about 1 to 2 hours) Tasks: run Scout, then Planner, then the Tirion worker, then the Verifier, back to back, on one real issue. Exit: a real input produces a useful, reviewable output. This is the organizer’s own exit condition for this milestone; do not proceed to Phase 16 until it is genuinely true.

**Phase 16 — Durable Checkpointing and Idempotency Layer** (about 2 to 3 hours) Tasks: persist run, task and step state after every completed step to a durable store (FR-7); add a stable idempotency key to every external write, PR creation, comments, issue updates (FR-8); read Omega’s own Recipe 39 first and follow its exact API rather than improvising. Exit: you can trace a mid-run kill by hand and convince yourself no external action would fire twice.

**Phase 17 — Decision / Retry Controller with Bounded Budget** (about 1.5 hours) Tasks: wire Verifier failures back to the Tirion worker up to a fixed retry count, 2 or 3 (FR-6). Exit: a deliberately broken task is retried the configured number of times, then correctly marked for human review instead of looping forever.

---

## Day 5 — Mon 21 Dec: Logging, Safety, Rehearsal

**Phase 18 — Structured Logging and Evidence Trail** (about 1.5 hours) Tasks: implement the runs/ folder and log schema from SRS Section 7 (FR-11). Exit: a full dry run of the Phase 15 loop, repeated twice, produces a readable night-shift.log and run-summary.json.

**Phase 19 — Morning Report Generator** (about 1 hour) Tasks: implement FR-12, completed work with links, checks run, retries or failures, and a Needs Human Review section. Exit: the report reads clearly to someone who wasn’t watching the run.

**Phase 20 — Safety Guardrails and Scope Limiting** (about 1 hour) Tasks: confirm FR-13, no auto-merge, branch-scoped least-privilege tokens, timeouts, concurrency limits, synthetic or permitted data only. Exit: a short checklist in your README, each item verifiably true in the code.

**Phase 21 — Short Pull-the-Plug Rehearsal (internal)** (about 1 hour) Tasks: start a task with multiple visible steps; kill the process mid-step; restart; confirm resume from the right checkpoint with no duplicate PR or comment (FR-9). Exit: a small, low-stakes rehearsal succeeds before you commit to the real 6-hour run. Maps to R4, R7.

**Phase 22 — Pre-Flight Checklist Before the Long Run** (about 30 to 45 min) Tasks: confirm spend ceiling, concurrency caps, and enough queued or discoverable work to fill 6+ hours without needing a human prompt, since answering an agent’s question counts as intervention under the rules. Exit: a written go or no-go checklist, every box ticked.

---

## Day 6 — Tue 22 Dec: The Long Run and Hardening

**Phase 23 — Full 6+ Hour Unattended Overnight Run** (about 6 to 8 hours wall-clock, start Monday night or Tuesday pre-dawn) Tasks: start the run; do not touch it; let the log run. Exit: six or more continuous hours, timestamped, with zero human touches recorded. Maps to FR-10, the single biggest rule in the event.

**Phase 24 — Live Pull-the-Plug Test and Evidence Capture** (about 1 hour, during or right after Phase 23) Tasks: for real this time, not a rehearsal, kill the live process mid-task, restart it, screen-record the resume, confirm no duplicated external effect. Exit: captured footage you can use directly in your demo (FR-14).

**Phase 25 — Quality-Gate Verification and Hardening Pass** (about 1 to 2 hours) Tasks: confirm main’s SonarQube gate is genuinely green after the run’s merged-in fixes, if any were merged by you manually post-run; fix anything the long run exposed. Exit: SonarQube Cloud shows a passing gate on main that you did not weaken.

**Phase 26 — README, Architecture Notes and Submission Content** (about 1.5 hours) Tasks: finalize the README against the checklist in the SRS, architecture, how each tool connects, setup commands, environment variables, how to run the 6-hour test and the recovery test, safety model, known limitations, other AI tools disclosed, license. Exit: a stranger could clone and run this from the README alone.

---

## Day 7 — Wed 23 Dec: Demo, Final Audit, Submit

**Phase 27 — Record and Edit the 3-Minute Demo Video** (about 2 to 3 hours) Tasks: follow the storyboard from the SRS research, problem and architecture, then Tirion and Vortex/SonarQube, then Omega roles and the run, then a real kill-and-resume, then final tests/gate/report, then links; keep it at 3:00 or under. Exit: final cut uploaded wherever you’ll host it, since no platform is mandated by the organizer.

**Phase 28 — Final Compliance Audit, Submission and Bonus Tasks** (about 1.5 to 2 hours, finish well before 11:59 PM IST) Tasks: re-read the rules line by line against your repo; submit the repo link, SonarQube project link, 6-hour run log, demo video link and feedback form on the WeMakeDevs project page; optionally post on X and LinkedIn tagging Sonar, Future AGI and WeMakeDevs and submit both links; optionally star the Omega repo on GitHub. Exit: the submission form shows complete, nothing left for 11:59 PM IST.

---

### Buffer note

This plan leaves no dedicated slack day. If Phase 23’s long run needs a second attempt, the only real buffer is compressing Phases 26 and 27, or starting the long run a few hours earlier on Day 6. Protect the long run above everything else; it is the one phase that cannot be rushed or faked.
