import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, ExternalLink, FileCode2, GitBranch, Lock, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TaskOutcome } from "@/lib/types";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pipeline")({
  head: () => ({
    meta: [{ title: "Task Queue — Night Crew Workspace" }],
  }),
  component: PipelinePage,
});

const OUTCOME_FILTERS: Array<{ id: "all" | TaskOutcome; label: string }> = [
  { id: "all", label: "All" },
  { id: "pr_opened", label: "PR Opened" },
  { id: "needs_human_review", label: "Escalated" },
  { id: "skipped", label: "Protected" },
  { id: "queued", label: "Queued" },
];

function PipelinePage() {
  const { runState } = useMission();
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | TaskOutcome>("all");
  const [selectedTaskId, setSelectedTaskId] = useState<string>("");

  const filteredTasks = useMemo(() => {
    if (outcomeFilter === "all") return runState.tasks;
    return runState.tasks.filter((t) => t.outcome === outcomeFilter);
  }, [runState.tasks, outcomeFilter]);

  const selectedTask =
    filteredTasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0] ?? runState.tasks[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Task Queue &amp; Patch Inspector
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Candidate issues ranked by blast radius, branch isolation, and bounded retry budget.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Card className="min-w-0 border-border bg-card shadow-none">
          <CardHeader className="space-y-3 border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Scouted Findings ({filteredTasks.length} / {runState.tasks.length})
              </CardTitle>
              <div
                className="flex flex-wrap gap-1"
                role="group"
                aria-label="Filter tasks by outcome"
              >
                {OUTCOME_FILTERS.map((f) => {
                  const active = outcomeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOutcomeFilter(f.id)}
                      className={cn(
                        "relative cursor-pointer rounded border px-2 py-0.5 font-mono text-[11px] transition-colors",
                        active
                          ? "border-primary/60 text-foreground"
                          : "border-border bg-terminal text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="pipeline-outcome-filter-pill"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded bg-primary/15"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="relative z-10">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-2">
            {filteredTasks.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {runState.tasks.length === 0
                  ? "No findings discovered yet. Start the external Omega + Tirion worker to populate the queue."
                  : "No tasks match the selected filter."}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="font-mono text-xs">Task</TableHead>
                    <TableHead className="font-mono text-xs">Rule</TableHead>
                    <TableHead className="font-mono text-xs">Target File</TableHead>
                    <TableHead className="font-mono text-xs">Blast</TableHead>
                    <TableHead className="font-mono text-xs">Outcome</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTasks.map((task) => {
                    const isSelected = selectedTask?.id === task.id;
                    return (
                      <TableRow
                        key={task.id}
                        onClick={() => setSelectedTaskId(task.id)}
                        className={cn(
                          "cursor-pointer border-border/70",
                          isSelected && "bg-accent/70",
                        )}
                      >
                        <TableCell className="font-mono text-xs font-semibold text-foreground">
                          {task.id}
                        </TableCell>
                        <TableCell>
                          <div className="font-mono text-xs text-primary">{task.rule}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {task.severity}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[200px] truncate font-mono text-xs text-muted-foreground">
                          {task.filePath}:{task.line}
                        </TableCell>
                        <TableCell className="font-mono text-xs uppercase text-muted-foreground">
                          {task.blastRadius}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "font-mono text-xs uppercase",
                            task.outcome === "pr_opened" && "text-signal-pass",
                            task.outcome === "needs_human_review" && "text-primary",
                            task.outcome === "in_progress" && "text-foreground",
                            (task.outcome === "skipped" || task.outcome === "queued") &&
                              "text-muted-foreground",
                          )}
                        >
                          {task.outcome.replaceAll("_", " ")}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {selectedTask ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selectedTask.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="min-w-0"
            >
              <Card className="min-w-0 border-border bg-card shadow-none">
                <CardHeader className="border-b border-border pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileCode2 className="h-4 w-4 text-primary" aria-hidden="true" />
                      <CardTitle className="font-mono text-sm text-foreground">
                        {selectedTask.id} · {selectedTask.rule}
                      </CardTitle>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {selectedTask.attemptCount}/{selectedTask.maxAttempts} attempts
                    </span>
                  </div>
                  <p className="text-xs text-foreground">{selectedTask.title}</p>
                </CardHeader>

                <CardContent className="space-y-4 pt-4 text-xs">
                  <div className="space-y-2 rounded-md border border-border bg-terminal p-3.5 font-mono">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">File</span>
                      <span className="truncate text-foreground">
                        {selectedTask.filePath}:{selectedTask.line}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Issue Key</span>
                      <span className="text-foreground">{selectedTask.sonarKey}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Branch</span>
                      <span className="flex items-center gap-1 truncate text-primary">
                        <GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {selectedTask.branchName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Idempotency</span>
                      <span className="truncate text-foreground">
                        {selectedTask.idempotencyKey}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Tokens</span>
                      <span className="tabular-nums text-foreground">
                        {selectedTask.tokensUsed.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {selectedTask.prUrl || selectedTask.sonarAnalysisUrl ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedTask.prUrl ? (
                        <a
                          href={selectedTask.prUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-terminal px-2.5 py-1.5 font-mono text-[11px] text-foreground transition-colors hover:border-primary/60"
                        >
                          PR #{selectedTask.prNumber}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                      {selectedTask.sonarAnalysisUrl ? (
                        <a
                          href={selectedTask.sonarAnalysisUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-terminal px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/60 hover:text-foreground"
                        >
                          SonarQube Branch
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  {selectedTask.skipReason ? (
                    <div className="flex items-start gap-2 rounded-md border border-border bg-terminal p-3.5">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <div className="space-y-1">
                        <div className="font-semibold text-foreground">Protected Path Policy</div>
                        <p className="leading-relaxed text-muted-foreground">
                          {selectedTask.skipReason}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {selectedTask.diffSummary ? (
                    <div className="space-y-2 rounded-md border border-signal-pass/35 bg-signal-pass/8 p-3.5">
                      <div className="flex items-center gap-1.5 font-semibold text-signal-pass">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Single-File Patch Summary
                      </div>
                      <p className="leading-relaxed text-foreground/90">
                        {selectedTask.diffSummary}
                      </p>
                    </div>
                  ) : null}

                  {selectedTask.diffLines && selectedTask.diffLines.length > 0 ? (
                    <div className="space-y-1.5">
                      <div className="font-mono text-[11px] text-muted-foreground">
                        Isolated Branch Diff Preview
                      </div>
                      <pre className="overflow-x-auto rounded-md border border-border bg-terminal p-3 font-mono text-[11px] leading-relaxed">
                        {selectedTask.diffLines.map((line, i) => (
                          <div
                            key={i}
                            className={cn(
                              line.startsWith("+") && !line.startsWith("+++") && "text-signal-pass",
                              line.startsWith("-") && !line.startsWith("---") && "text-signal-fail",
                              line.startsWith("@@") && "text-primary",
                              !line.startsWith("+") &&
                                !line.startsWith("-") &&
                                !line.startsWith("@@") &&
                                "text-muted-foreground",
                            )}
                          >
                            {line}
                          </div>
                        ))}
                      </pre>
                    </div>
                  ) : null}

                  {selectedTask.failureReason ? (
                    <div className="space-y-1.5 rounded-md border border-primary/45 bg-primary/10 p-3.5">
                      <div className="flex items-center gap-1.5 font-semibold text-primary">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        Retry Escalation
                      </div>
                      <p className="leading-relaxed text-muted-foreground">
                        {selectedTask.failureReason}
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}
