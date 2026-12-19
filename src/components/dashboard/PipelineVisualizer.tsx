import { AlertTriangle, CheckCircle2, FileCode2 } from "lucide-react";
import { motion } from "motion/react";

import { PIPELINE_STAGES } from "@/lib/mock-run-data";
import type { PipelineStageId, RunState, StageStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PipelineVisualizerProps {
  state: RunState;
}

function getStageStatus(
  stageId: PipelineStageId,
  state: RunState,
  stageOrder: PipelineStageId[],
): StageStatus {
  if (state.status === "completed") return "completed";
  if (state.status === "idle") return "pending";

  const currentIdx = stageOrder.indexOf(state.currentStage);
  const idx = stageOrder.indexOf(stageId);

  if (state.status === "crashed") {
    if (idx < currentIdx) return "completed";
    if (idx === currentIdx) return "crashed";
    return "pending";
  }

  if (idx < currentIdx) return "completed";
  if (idx === currentIdx) return "active";
  return "pending";
}

export function PipelineVisualizer({ state }: PipelineVisualizerProps) {
  const stageOrder = PIPELINE_STAGES.map((s) => s.id);
  const currentTask = state.tasks[state.currentTaskIndex];
  const completedCount = state.tasks.filter(
    (t) => t.outcome === "pr_opened" || t.outcome === "needs_human_review",
  ).length;
  const actionableCount = state.tasks.filter((t) => t.outcome !== "skipped").length;

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              Remediation Loop
            </h2>
            <span className="font-mono text-xs text-muted-foreground">
              {completedCount}/{actionableCount} tasks finished
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Bounded single-file fixes verified by tests and SonarQube before any pull request opens.
          </p>
        </div>

        {currentTask ? (
          <div className="flex items-center gap-2 rounded-md border border-border bg-terminal px-3 py-1.5 font-mono text-xs">
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="font-semibold text-foreground">{currentTask.id}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-primary">{currentTask.rule}</span>
            <span className="text-muted-foreground">·</span>
            <span className="max-w-[180px] truncate text-muted-foreground">
              {currentTask.filePath}
            </span>
          </div>
        ) : null}
      </div>

      <ol
        className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-3 xl:grid-cols-6"
        aria-label="Agent pipeline stages"
      >
        {PIPELINE_STAGES.map((stage) => {
          const status = getStageStatus(stage.id, state, stageOrder);

          return (
            <li
              key={stage.id}
              className={cn(
                "relative flex flex-col justify-between p-4 transition-colors",
                status === "completed" && "bg-signal-pass/5",
                status === "active" && "bg-primary/8",
                status === "crashed" && "bg-signal-fail/8",
              )}
            >
              {status === "active" ? (
                <motion.span
                  layoutId="pipeline-active-stage-outline"
                  transition={{ type: "spring", stiffness: 320, damping: 28 }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-primary"
                  aria-hidden="true"
                />
              ) : null}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {stage.stepNumber}
                  </span>
                  {status === "completed" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-signal-pass" aria-label="Completed" />
                  ) : status === "active" ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-primary">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                      Active
                    </span>
                  ) : status === "crashed" ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-signal-fail">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      Halted
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-muted-foreground">Queued</span>
                  )}
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-foreground">{stage.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {stage.description}
                </p>
              </div>

              <div className="mt-3 pt-2 font-mono text-[11px] text-muted-foreground">
                {stage.agent}
              </div>
            </li>
          );
        })}
      </ol>

      {currentTask ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-terminal/70 px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium text-foreground">{currentTask.title}</span>
            <span className="font-mono text-muted-foreground">{currentTask.branchName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums text-muted-foreground">
            <span>
              Attempt {currentTask.attemptCount}/{currentTask.maxAttempts}
            </span>
            <span>{currentTask.idempotencyKey}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
