import type { PipelineStageDefinition } from "@/lib/types";

export const PIPELINE_STAGES: PipelineStageDefinition[] = [
  {
    id: "schedule",
    title: "Schedule & Guard",
    agent: "Orchestrator",
    stepNumber: "01",
    description:
      "Arms a durable run window inside @future-agi/omega-core with spend caps, PID tracking, and protected-branch guards.",
  },
  {
    id: "scout",
    title: "SonarQube Scout",
    agent: "Scout",
    stepNumber: "02",
    description:
      "Queries SonarQube Cloud read-only for open issues, project measures, and current base-branch Quality Gate status.",
  },
  {
    id: "planner",
    title: "Scope Planner",
    agent: "Planner",
    stepNumber: "03",
    description:
      "Excludes auth, payment, billing, infra, migration, and secret paths, selecting one safe bounded task per cycle.",
  },
  {
    id: "tirion",
    title: "Tirion Patch Worker",
    agent: "Tirion",
    stepNumber: "04",
    description:
      "Runs headless tirion inside an isolated git worktree branch to implement a minimal single-issue remediation.",
  },
  {
    id: "verifier",
    title: "Quality Gate Verifier",
    agent: "Verifier",
    stepNumber: "05",
    description:
      "Executes the target repository test suite, runs SonarQube analysis on the branch, and checks the unchanged gate.",
  },
  {
    id: "reporter",
    title: "PR & Morning Reporter",
    agent: "Reporter",
    stepNumber: "06",
    description:
      "Opens an idempotent review-only PR when verified, escalates retry failures honestly, and writes the morning report.",
  },
];
