import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { PipelineVisualizer } from "@/components/dashboard/PipelineVisualizer";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/overview")({
  head: () => ({
    meta: [
      { title: "Overview — Night Crew Workspace" },
      {
        name: "description",
        content:
          "Live operational overview for the external Omega and Tirion overnight remediation worker.",
      },
    ],
  }),
  component: OverviewPage,
});

function OverviewPage() {
  const { runState } = useMission();

  const prsOpened = runState.tasks.filter((t) => t.outcome === "pr_opened").length;
  const gatePassed = runState.metrics.qualityGateAfter === "OK";
  const recentLogs = runState.logs.slice(-5).reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Mission Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live run progress across the 6-stage remediation loop.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <Link
            to="/pipeline"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Task Queue
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/recovery"
            className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Crash Recovery
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/report"
            className="inline-flex items-center gap-1 font-medium text-primary transition-colors hover:underline"
          >
            Morning Report ({prsOpened} PRs)
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <PipelineVisualizer state={runState} />

      <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-lg border border-border bg-card lg:grid-cols-4 lg:divide-y-0">
        <Link to="/pipeline" className="block px-5 py-4 transition-colors hover:bg-muted/30">
          <div className="text-xs text-muted-foreground">Overnight Window</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {runState.elapsedHours.toFixed(2)}h
          </div>
          <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
            of {runState.targetHours.toFixed(1)}h target · Task Queue
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </div>
        </Link>

        <Link to="/recovery" className="block px-5 py-4 transition-colors hover:bg-muted/30">
          <div className="text-xs text-muted-foreground">Checkpoints</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-foreground">
            {runState.checkpoints.length}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            {runState.duplicatePrsPrevented > 0
              ? `${runState.duplicatePrsPrevented} duplicate PR blocked`
              : "Inspect recovery ledger"}
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </div>
        </Link>

        <Link to="/settings" className="block px-5 py-4 transition-colors hover:bg-muted/30">
          <div className="text-xs text-muted-foreground">Spend</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-primary">
            ${runState.estimatedCostUsd.toFixed(4)}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
            cap ${runState.budgetCapUsd.toFixed(2)} · {runState.tokensUsed.toLocaleString()} tok
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </div>
        </Link>

        <Link to="/quality-gate" className="block px-5 py-4 transition-colors hover:bg-muted/30">
          <div className="text-xs text-muted-foreground">Gate Verdict</div>
          <div
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold",
              gatePassed
                ? "text-signal-pass"
                : runState.metrics.qualityGateAfter === "FAILED"
                  ? "text-primary"
                  : "text-muted-foreground",
            )}
          >
            {runState.metrics.qualityGateAfter}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            View gate metrics
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </div>
        </Link>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold text-foreground">Recent Activity</h2>
          <Link
            to="/logs"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:underline"
          >
            Full Audit Log ({runState.logs.length})
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {recentLogs.length === 0 ? (
          <div className="bg-terminal px-5 py-8 text-center font-mono text-xs text-muted-foreground">
            No worker events recorded yet. Start tech-debt-night-crew to stream real execution logs.
          </div>
        ) : (
          <ul className="divide-y divide-border bg-terminal font-mono text-xs">
            {recentLogs.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:gap-3"
              >
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {entry.timestamp}
                </span>
                <span className="shrink-0 font-semibold text-primary">[{entry.agent}]</span>
                <span className="text-foreground/90">{entry.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
