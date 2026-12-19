# Detailed 20-Phase Execution Plan
## Tech Debt Night Crew — Complete System Redesign & Engineering Roadmap

This 20-phase plan structures the full transition from a single overloaded template dashboard into a cohesive, production-grade multi-page product with a dedicated Landing Page, refined non-AI-template visual system, zero-duplication workspace pages, clean copy, and full verification.

---

### Part A — Documentation, Information Architecture & Visual System (Phases 1–5)

1. **Phase 1 — SRS & Scope Lock:**  
   Consolidate functional and non-functional specifications in `docs/SRS.md`, separating external CLI runner responsibilities from the web application's presentation layer.
2. **Phase 2 — Route & Shell Boundary Design:**  
   Separate `/` (public product Landing Page with top header navigation) from the authenticated/operator workspace routes (`/overview`, `/pipeline`, `/recovery`, `/quality-gate`, `/logs`, `/report`, `/settings`) wrapped in `MissionShell`.
3. **Phase 3 — Anti-Template Palette Calibration:**  
   Replace generic blue-navy + neon cyan/green AI styling in `src/styles.css` with a warm-obsidian neutral dark canvas (`oklch(0.13 0.008 260)`), stepped graphite panels, hairline dividers, and a restrained warm-amber primary brand accent (`oklch(0.76 0.145 65)`).
4. **Phase 4 — Typography & Copy Scrubbing:**  
   Lock `IBM Plex Sans` + `JetBrains Mono` (`tabular-nums`), remove all leaked internal identifiers (`FR-*`, `SRS Section 7`, `localStorage[...]`, raw internal directory jargon), and write crisp human-facing product copy.
5. **Phase 5 — Design System & Figma Alignment:**  
   Sync `DESIGN.md`, `.impeccable/design.json`, and the companion Figma design file so code tokens, typography, and motion curves share one source of truth.

---

### Part B — Domain State, Telemetry Data & Runner Engine (Phases 6–9)

6. **Phase 6 — Typed Domain Contracts (`src/lib/types.ts`):**  
   Define clean interfaces for `RunState`, `RemediationTask`, `CheckpointRecord`, `LogEntry`, `SonarMetricsSnapshot`, and `CloudConfig`.
7. **Phase 7 — Realistic Remediation Dataset (`src/lib/mock-run-data.ts`):**  
   Author authentic TypeScript tech-debt remediation scenarios (cognitive complexity refactor, nullish guard fix, CSV escaping cleanup, bounded-retry escalation on DST cron drift, and protected auth boundary exclusion) with zero internal boilerplate.
8. **Phase 8 — Deterministic State Machine (`src/lib/runner-engine.ts`):**  
   Implement step-by-step execution across the 6 stages, atomic checkpoint persistence, `Pull-the-Plug` crash simulation, idempotency-checked resumption, and JSON/Log exporters.
9. **Phase 9 — Shared Workspace Context (`src/lib/mission-context.tsx`):**  
   Mount `MissionProvider` at root level so live runs, crash states, and settings persist seamlessly across route transitions.

---

### Part C — Dedicated Landing Page & Workspace Shell (Phases 10–12)

10. **Phase 10 — Product Landing Page (`/`):**  
    Build a high-craft editorial landing page at `src/routes/index.tsx` featuring:
    - Minimal top bar (`Night Crew`, section anchors, `Open Mission Control` CTA)
    - Above-the-fold product thesis + live interactive 6-stage loop preview
    - Numbered overnight workflow walkthrough (clean editorial rows, zero repetitive 3-card clichés)
    - Branch isolation & diff proof showcase + direct CTAs to `/overview` and `/recovery`
11. **Phase 11 — Conditional Shell Layout (`MissionShell` + `__root.tsx`):**  
    Render `/` in clean full-width landing mode while wrapping `/overview` and all operational routes in the left-rail `MissionShell` with mobile `Sheet` drawer and sticky global run controls.
12. **Phase 12 — Compositor Motion Choreography (`motion/react`):**  
    Configure `<MotionConfig reducedMotion="user">`, shared `layoutId` spring tabs/stage indicators, `AnimatePresence` crash banners, and `160ms` exponential ease-out route transitions.

---

### Part D — Distinct, Zero-Duplication Workspace Pages (Phases 13–17)

13. **Phase 13 — Mission Overview (`/overview`):**  
    Focused operational summary: compact 6-stage live stepper, inline hairline KPI strip (Window, Checkpoints, Spend, Gate Verdict), recent 5-line activity tail, and quick navigation links—removing duplicated sub-page widgets.
14. **Phase 14 — Pipeline & Task Queue (`/pipeline`):**  
    Dedicated queue table paired with a rich selected-task inspector (branch diff summary, Sonar rule, attempt budget, and safety exclusion rationale).
15. **Phase 15 — Crash Recovery Bench (`/recovery`):**  
    Dedicated Pull-the-Plug simulator, Idempotency Lock Registry, and full Checkpoint Ledger with expandable JSON inspection.
16. **Phase 16 — Quality Gate (`/quality-gate`) & Audit Log (`/logs`):**  
    Dedicated Before/After comparison bars + rule verification table on `/quality-gate`, and full-height filterable ISO-8601 terminal + evidence downloads on `/logs`.
17. **Phase 17 — Morning Report (`/report`) & Settings (`/settings`):**  
    Dedicated PR triage deck + one-click Markdown report copy on `/report`, and clean external runner/repo/budget settings on `/settings`.

---

### Part E — Automated & Real-Browser Quality Assurance (Phases 18–20)

18. **Phase 18 — Unit & Route Test Suite:**  
    Update Vitest tests to verify all 8 routes (`/`, `/overview`, `/pipeline`, `/recovery`, `/quality-gate`, `/logs`, `/report`, `/settings`) plus runner state transitions, crash recovery idempotency, and exports.
19. **Phase 19 — Static, Lint & Design-System Audits:**  
    Run `tsc --noEmit`, ESLint, Prettier, Impeccable deterministic detector (`detect --json`), and production SSR/client `vite build` with zero errors.
20. **Phase 20 — Multi-Viewport Real Browser QA:**  
    Inspect `/` landing page and workspace pages in Playwright across desktop (`1440px`) and mobile (`375px`), verifying zero console errors, zero horizontal overflow, clean copy with zero internal code leaks, and interactive Pull-the-Plug + navigation flows.
