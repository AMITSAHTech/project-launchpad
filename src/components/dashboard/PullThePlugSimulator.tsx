import { CheckCircle2, Copy, ShieldAlert, Terminal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { RunState } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PullThePlugSimulatorProps {
  state: RunState;
}

export function PullThePlugSimulator({ state }: PullThePlugSimulatorProps) {
  const isCrashed = state.status === "crashed";
  const latestCheckpoints = state.checkpoints.slice(-5).reverse();

  const killCommand = state.pid
    ? `Stop-Process -Id ${state.pid} -Force  # or kill -9 ${state.pid}`
    : "Stop-Process -Name node -Force  # stop the active orchestrator process";
  const restartCommand = "cd tech-debt-night-crew && npm run long-run";

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`Copied ${label}.`);
    } catch {
      toast.error("Clipboard write blocked by browser permissions.");
    }
  };

  return (
    <div
      className={cn(
        "rounded-lg border bg-card",
        isCrashed ? "border-signal-fail/70" : "border-border",
      )}
    >
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-sm font-semibold text-foreground">
          Live Process Crash Recovery Protocol
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Stop the real external Omega worker mid-task and restart it. Checkpoints are written
          atomically on disk so completed external writes are never repeated.
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-terminal/50">
        <div className="px-5 py-3">
          <div className="text-[11px] text-muted-foreground">Committed Checkpoints</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
            {state.checkpoints.length}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-muted-foreground">Observed Recoveries</div>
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
        <div className="space-y-2.5 rounded-md border border-border bg-terminal p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <Terminal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Real Pull-the-Plug Test Commands
          </div>

          <div className="space-y-2 font-mono text-[11px]">
            <div className="flex items-center justify-between gap-2 rounded border border-border/70 bg-background px-2.5 py-2">
              <span className="truncate text-foreground">1. {killCommand}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => copyText("interrupt command", killCommand)}
                className="h-6 px-2"
                aria-label="Copy interrupt command"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded border border-border/70 bg-background px-2.5 py-2">
              <span className="truncate text-signal-pass">2. {restartCommand}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => copyText("restart command", restartCommand)}
                className="h-6 px-2"
                aria-label="Copy restart command"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>

        {isCrashed ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-signal-fail/55 bg-signal-fail/10 p-3 text-xs"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-signal-fail" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-foreground">
                Worker interrupted at stage{" "}
                <span className="font-mono text-signal-fail">{state.currentStage}</span> (step{" "}
                <span className="font-mono">{state.currentStepIndex}</span>)
              </div>
              <p className="text-muted-foreground">
                Restarting reads the latest atomic checkpoint, records a RECOVERY log entry, and
                skips already-completed idempotency keys.
              </p>
            </div>
          </div>
        ) : null}

        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Recent Atomic Checkpoints</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              step_index={state.currentStepIndex}
            </span>
          </div>

          {latestCheckpoints.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-terminal/60 px-4 py-6 text-center text-xs text-muted-foreground">
              No checkpoints recorded yet. Start the worker to capture real durable state.
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border bg-terminal">
              {latestCheckpoints.map((chk) => (
                <li
                  key={chk.id}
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
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
