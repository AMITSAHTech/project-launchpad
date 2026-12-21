# Omega Integration Architecture

`tech-debt-night-crew` wires its five operational roles directly into `@future-agi/omega-core` (`createOmega`, `agent`, `tool`) in [`src/omegaRuntime.ts`](src/omegaRuntime.ts):

- **Agents Registered:** `scout`, `planner`, `worker`, `verifier`, `reporter`
- **Tools Registered:** `scout_sonarqube`, `plan_safe_task`, `run_tirion_fix`, `verify_quality_gate`, `write_morning_report`
- **Handoff Flow:** `scout` → `planner` → (`worker` ↔ `verifier`) → `reporter`
- **Model Configuration:** Set `OMEGA_MODEL` (e.g. `anthropic:claude-sonnet-4-20250514` or `openai:gpt-4o-mini`) alongside your provider key via `omega login <vendor> --api-key` or environment variables.
- **Durability Layer:** Atomic temp-file-and-rename checkpointing (`runs/checkpoint.json`), append-only ISO-8601 logs (`runs/night-shift.log`), deterministic idempotency keys, and live read-only status export (`runs/run-state.json`).
