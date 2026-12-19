import { AlertOctagon, CheckCircle2, ExternalLink, Lock } from "lucide-react";

import type { CloudConfig, RunState } from "@/lib/types";

interface MorningReportCardProps {
  state: RunState;
  config: CloudConfig;
}

export function MorningReportCard({ state, config }: MorningReportCardProps) {
  const prsOpened = state.tasks.filter((t) => t.outcome === "pr_opened");
  const escalated = state.tasks.filter((t) => t.outcome === "needs_human_review");
  const skipped = state.tasks.filter((t) => t.outcome === "skipped");
  const queuedOrActive = state.tasks.filter(
    (t) => t.outcome === "queued" || t.outcome === "in_progress",
  );

  return (
    <div className="space-y-6">
      {/* Executive Summary Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-lg border border-border bg-card lg:grid-cols-4 lg:divide-y-0">
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Overnight Window</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
            {state.simulatedHoursElapsed.toFixed(2)}h / {state.targetHours.toFixed(1)}h
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Findings Scouted</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
            {state.tasks.length} issues
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Tokens Consumed</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-foreground">
            {state.tokensUsed.toLocaleString()}
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Spend vs Cap</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-signal-pass">
            ${state.estimatedCostUsd.toFixed(2)} / ${state.budgetCapUsd.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Two-Column Triage Deck */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-signal-pass" aria-hidden="true" />
              Verified Pull Requests ({prsOpened.length})
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground">
              {queuedOrActive.length} pending
            </span>
          </div>

          {prsOpened.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-card/50 px-4 py-8 text-center text-xs text-muted-foreground">
              No pull requests opened yet. Start or step the remediation run to verify fixes.
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {prsOpened.map((task) => (
                <li key={task.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                        <span className="font-semibold text-signal-pass">PR #{task.prNumber}</span>
                        <span className="text-muted-foreground">·</span>
                        <span className="text-foreground">{task.rule}</span>
                        <span className="text-[11px] text-muted-foreground">{task.severity}</span>
                      </div>
                      <p className="text-sm font-medium text-foreground">{task.title}</p>
                    </div>

                    {task.prUrl ? (
                      <a
                        href={task.prUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-terminal px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:border-primary/60"
                      >
                        Inspect PR
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>

                  {task.diffSummary ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {task.diffSummary}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[11px] text-muted-foreground">
                    <span>{task.filePath}</span>
                    <span>{task.idempotencyKey}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <AlertOctagon className="h-4 w-4 text-primary" aria-hidden="true" />
              Needs Human Review &amp; Policy Exclusions
            </h2>
            <span className="font-mono text-[11px] text-muted-foreground">main untouched</span>
          </div>

          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {escalated.map((task) => (
              <li key={task.id} className="space-y-1.5 p-4">
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="font-semibold text-primary">ESCALATED · {task.rule}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {task.attemptCount}/{task.maxAttempts} attempts
                  </span>
                </div>
                <p className="text-sm font-medium text-foreground">{task.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {task.failureReason}
                </p>
                <div className="font-mono text-[11px] text-muted-foreground">{task.filePath}</div>
              </li>
            ))}

            {skipped.map((task) => (
              <li key={task.id} className="space-y-1.5 p-4">
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-muted-foreground">
                    <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    PROTECTED BOUNDARY · {task.rule}
                  </span>
                  <span className="text-[11px] text-muted-foreground">excluded</span>
                </div>
                <p className="text-sm font-medium text-foreground">{task.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{task.skipReason}</p>
                <div className="font-mono text-[11px] text-muted-foreground">{task.filePath}</div>
              </li>
            ))}

            {escalated.length === 0 && skipped.length === 0 ? (
              <li className="px-4 py-8 text-center text-xs text-muted-foreground">
                No escalated or excluded items recorded.
              </li>
            ) : null}
          </ul>

          {config.mode === "simulation" ? (
            <p className="text-[11px] text-muted-foreground">
              Running in Simulated Run mode. Connect your external worker in Settings to stream live
              repository events.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
