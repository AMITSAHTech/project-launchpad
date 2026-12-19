# Night Crew — Web-Hosted Architecture & Implementation Reference

> **Companion Specs:** [docs/SRS.md](./SRS.md) · [docs/20_Phase_Execution_Plan.md](./20_Phase_Execution_Plan.md)  
> **Runtime Boundary:** The Omega orchestration loop and Tirion headless CLI execute outside the web client; this application provides the public landing page, operator workspace, interactive crash-recovery bench, and Morning Report deck.

---

## 1. System Architecture

```text
+-----------------------------------------------------------------------------------+
|                        Night Crew — Web Application                               |
+-----------------------------------------------------------------------------------+
|  Public Entry (/)                                                                 |
|    - Product hero, interactive branch diff preview, 6-stage loop, safety proof    |
|                                                                                   |
|  Operational Workspace (/overview .. /settings)                                   |
|    1. /overview      — Live 6-stage stepper, summary KPIs, 5-line activity tail   |
|    2. /pipeline      — Task queue table, outcome filters, isolated diff preview   |
|    3. /recovery      — Pull-the-Plug kill/resume bench, idempotency registry      |
|    4. /quality-gate  — Sonar way conditions, Before/After bars, rule matrix       |
|    5. /logs          — Full-height ISO-8601 terminal, filters, JSON/Log exports   |
|    6. /report        — Verified PRs, Needs Human Review, Markdown report export   |
|    7. /settings      — Repo/Sonar config, Simulation vs Live runner probe         |
+-----------------------------------------------------------------------------------+
        |                                       |                               |
        v                                       v                               v
+-------------------+               +----------------------+        +-------------------+
|  SonarQube Cloud  |               |  Tirion Headless CLI |        |  GitHub REST API  |
|  Quality Gate API |               |  & Omega Workers     |        |  Branch & PR Ops  |
+-------------------+               +----------------------+        +-------------------+
```

---

## 2. Project File Structure

```text
docs/
  ├── SRS.md                              <-- Functional & non-functional requirements
  ├── 20_Phase_Execution_Plan.md          <-- 20-phase delivery roadmap
  └── SRS_and_Architecture_Plan.md        <-- Architecture & module map
src/
  ├── components/
  │   ├── layout/
  │   │   └── MissionShell.tsx            <-- Conditional sidebar shell + global controls
  │   ├── dashboard/
  │   │   ├── PipelineVisualizer.tsx      <-- 6-stage hairline stepper
  │   │   ├── PullThePlugSimulator.tsx    <-- Kill/resume crash recovery bench
  │   │   ├── StreamingTerminal.tsx       <-- ISO-8601 log viewer + exports
  │   │   ├── MorningReportCard.tsx       <-- Verified PRs + human review queue
  │   │   └── SonarMetricsCard.tsx        <-- Quality Gate deltas
  │   └── ui/                             <-- Accessible shadcn/ui primitives
  ├── lib/
  │   ├── types.ts                        <-- RunState, Task, Checkpoint, Log schemas
  │   ├── mock-run-data.ts                <-- Reproducible evaluation dataset
  │   ├── runner-engine.ts                <-- State machine, budget cap, idempotency
  │   ├── mission-context.tsx             <-- Shared provider & live runner sync
  │   └── use-mission.ts                  <-- Typed context consumer hook
  └── routes/
      ├── __root.tsx                      <-- Root shell, MotionConfig, fonts
      ├── index.tsx                       <-- Public Landing Page (/)
      ├── overview.tsx                    <-- Mission Overview (/overview)
      ├── pipeline.tsx                    <-- Task Queue & Diff Inspector (/pipeline)
      ├── recovery.tsx                    <-- Crash Recovery & Ledger (/recovery)
      ├── quality-gate.tsx                <-- Quality Gate & Conditions (/quality-gate)
      ├── logs.tsx                        <-- Audit Log & Exports (/logs)
      ├── report.tsx                      <-- Morning Report & Markdown (/report)
      └── settings.tsx                    <-- Repository & Runner Settings (/settings)
```
