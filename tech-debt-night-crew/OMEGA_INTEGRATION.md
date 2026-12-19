# Wiring orchestrator.ts into Omega

Confirmed in research:
- `@future-agi/omega-core` exports `runAgent`, `tool`, and `runSocietyTree`.
- `runSocietyTree({ goal, roles })` runs a multi-role agent team toward a
  goal.
- Durable state has a dedicated package, `@future-agi/omega-memory`.
- The exact parameter shapes of `tool(...)` and how a long-running or
  scheduled process is defined were NOT confirmed in this research pass.
  The official source for that is Omega's own Cookbook:
  - Recipe 39 - save progress and recover from a crash
  - Recipe 41 - run an agent every night
  - Recipe 45 - triage desk with handoffs
  - Recipe 46 - planner, solver and verifier team
  - Recipe 52 - run a coding agent's command line as a worker

## Suggested approach

1. Run `omega init my-night-shift` (Phase 9) and open the generated
   scaffold. Note how it defines a long-running or scheduled agent, and
   how it expects a "tool" or "step" function to be shaped.
2. Wrap each function already written in `src/agents/*.ts`
   (`scoutRepository`, `planNextTask`, `runTirionWorker`, `verify`,
   `writeMorningReport`) as whatever Omega calls a tool/step in its
   generated scaffold. Their signatures are plain and dependency-free by
   design, so this should be a thin wrapper, not a rewrite.
3. Either let Omega own checkpointing, if Recipe 39's pattern covers your
   needs, or keep this project's own `src/lib/checkpoint.ts` and
   `src/lib/idempotency.ts` running underneath it - both are legitimate;
   the hackathon rule is about the outcome (no repeated finished work
   after a restart), not which layer provides it.
4. Re-run Phase 15 (the single-task dry run) after wiring, before
   trusting it for the 6-hour run.
