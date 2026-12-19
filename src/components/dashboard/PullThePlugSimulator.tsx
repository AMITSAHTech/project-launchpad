import { CheckCircle2, Play, PowerOff, RotateCcw, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { Button } from "@/components/ui/button";
import type { RunState } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PullThePlugSimulatorProps {
  state: RunState;
  onPullThePlug: () => void;
  onResumeFromCheckpoint: () => void;
}

export function PullThePlugSimulator({
  state,
  onPullThePlug,
  onResumeFromCheckpoint,
}: PullThePlugSimulatorProps) {
  const isCrashed = state.status === "crashed";
  const canCrash = state.status === "running" || state.status === "paused";
  const latestCheckpoints = state.checkpoints.slice(-5).reverse();
  const latest = state.checkpoints.at(-1);

  return (
    <div
      className={cn(
        "rounded-lg border bg-card",
        isCrashed ? "border-signal-fail/70" : "border-border",
      )}
    >
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Crash Recovery &amp; Idempotency Bench
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Simulate an abrupt process kill mid-step, then resume from the latest durable checkpoint
            with zero duplicate pull requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={!canCrash}
            onClick={onPullThePlug}
            className="gap-1.5"
          >
            <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
            Pull the Plug
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={!isCrashed}
            onClick={onResumeFromCheckpoint}
            className="gap-1.5 bg-signal-pass text-primary-foreground hover:bg-signal-pass/90"
          >
            {isCrashed ? (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Resume From Checkpoint
          </Button>
        </div>
      </div>

      {/* Inline hairline KPI strip (no nested boxes) */}
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-terminal/50">
        <div className="px-5 py-3">
          <div className="text-[11px] text-muted-foreground">Committed Checkpoints</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {state.checkpoints.length}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-muted-foreground">Crash Simulations</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-primary">
            {state.crashCount}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-muted-foreground">Duplicate PRs Blocked</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-signal-pass">
            {state.duplicatePrsPrevented}
          </div>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <AnimatePresence initial={false}>
          {isCrashed ? (
            <motion.div
              key="crash-alert-banner"
              role="status"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-start gap-2.5 rounded-md border border-signal-fail/55 bg-signal-fail/10 p-3 text-xs"
            >
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-signal-fail"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <div className="font-semibold text-foreground">
                  Worker terminated mid-step at stage{" "}
                  <span className="font-mono text-signal-fail">{state.currentStage}</span> (step{" "}
                  <span className="font-mono">{state.currentStepIndex}</span>)
                </div>
                <p className="text-muted-foreground">
                  {latest
                    ? `Latest persisted checkpoint (${latest.idempotencyKey}) is intact. Resuming verifies external PR state and continues cleanly.`
                    : "Halted prior to step 1. Resuming starts safely from step 0."}
                </p>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Recent Atomic Checkpoints</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              step_index={state.currentStepIndex}
            </span>
          </div>

          {latestCheckpoints.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-terminal/60 px-4 py-6 text-center text-xs text-muted-foreground">
              Start or step the shift to record durable step checkpoints.
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-terminal">
              {latestCheckpoints.map((chk) => (
                <motion.li
                  key={chk.id}
                  layout
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col justify-between gap-1.5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-signal-pass"
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-foreground">step #{chk.stepIndex}</span>
                      <span className="text-primary">{chk.stageId}</span>
                      <span className="truncate text-muted-foreground">{chk.idempotencyKey}</span>
                    </div>
                    <p className="truncate pl-5 text-[11px] text-muted-foreground">{chk.note}</p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 pl-5 font-mono text-[10px] sm:pl-0",
                      chk.externalSideEffectDone ? "text-signal-pass" : "text-muted-foreground",
                    )}
                  >
                    {chk.externalSideEffectDone ? "ext-write locked" : "read/plan"}
                  </span>
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
