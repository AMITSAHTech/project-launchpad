import { createFileRoute } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";

import { PullThePlugSimulator } from "@/components/dashboard/PullThePlugSimulator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMission } from "@/lib/use-mission";

export const Route = createFileRoute("/recovery")({
  head: () => ({
    meta: [{ title: "Crash Recovery — Night Crew Workspace" }],
  }),
  component: CrashRecoveryPage,
});

function CrashRecoveryPage() {
  const { runState, refreshNow } = useMission();
  const [expandedCheckpointIds, setExpandedCheckpointIds] = useState<string[]>([]);

  const reversedCheckpoints = [...runState.checkpoints].reverse();

  const toggleExpanded = (id: string) => {
    setExpandedCheckpointIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCopyJson = async (payload: unknown) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      toast.success("Checkpoint JSON copied to clipboard.");
    } catch {
      toast.error("Clipboard write blocked by browser permissions.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Crash Recovery &amp; Checkpoint Ledger
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real atomic checkpoint persistence and idempotency lock state reported by the external
            worker process.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refreshNow()}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Re-read Runner State
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PullThePlugSimulator state={runState} />

        <Card className="border-border bg-card shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <CardTitle className="text-sm font-semibold text-foreground">
                  Idempotency Key Registry
                </CardTitle>
              </div>
              <span className="font-mono text-[11px] text-signal-pass">
                Zero-duplicate guarantee
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Every external write carries a deterministic key verified before opening a pull
              request after recovery.
            </p>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            {runState.tasks.length === 0 ? (
              <div className="rounded-md border border-dashed border-border bg-terminal/60 px-4 py-8 text-center text-xs text-muted-foreground">
                No tasks discovered yet. Keys register once the Scout agent indexes real findings.
              </div>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border bg-terminal">
                {runState.tasks.map((task) => {
                  const locked = runState.checkpoints.some(
                    (c) => c.taskId === task.id && c.externalSideEffectDone,
                  );
                  return (
                    <li
                      key={task.id}
                      className="flex flex-col justify-between gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono font-semibold text-foreground">
                          {task.idempotencyKey}
                        </div>
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {task.branchName}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {task.outcome === "pr_opened" ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-signal-pass">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {task.prNumber ? `PR #${task.prNumber} locked` : "PR locked"}
                          </span>
                        ) : locked ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-primary">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            Branch write locked
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {task.outcome === "skipped" ? "Excluded" : "Pending"}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="rounded-md border border-border bg-terminal/55 px-3.5 py-3 font-mono text-[11px] text-muted-foreground">
              Last persisted commit:{" "}
              <span className="text-foreground">
                {runState.lastCheckpointAt ?? "Awaiting step 1"}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border bg-card shadow-none">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-sm font-semibold text-foreground">
            Durable Checkpoint Ledger ({runState.checkpoints.length})
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Expand any row to inspect its serialized atomic JSON checkpoint payload.
          </p>
        </CardHeader>
        <CardContent className="pt-2">
          {reversedCheckpoints.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-terminal/60 px-4 py-8 text-center text-xs text-muted-foreground">
              No checkpoints recorded yet. Run the external worker to populate the ledger.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="w-8" aria-label="Expand row" />
                  <TableHead className="font-mono text-xs">Step</TableHead>
                  <TableHead className="font-mono text-xs">Task</TableHead>
                  <TableHead className="font-mono text-xs">Stage</TableHead>
                  <TableHead className="font-mono text-xs">Idempotency Key</TableHead>
                  <TableHead className="font-mono text-xs">External Lock</TableHead>
                  <TableHead className="font-mono text-xs">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reversedCheckpoints.map((chk) => {
                  const isExpanded = expandedCheckpointIds.includes(chk.id);
                  return (
                    <Fragment key={chk.id}>
                      <TableRow
                        onClick={() => toggleExpanded(chk.id)}
                        className="cursor-pointer border-border/70 font-mono text-xs"
                      >
                        <TableCell className="w-8 pr-0 text-muted-foreground">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpanded(chk.id);
                            }}
                            aria-expanded={isExpanded}
                            aria-label={`Toggle JSON for checkpoint step ${chk.stepIndex}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-muted/50 hover:text-foreground"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </TableCell>
                        <TableCell className="font-semibold text-foreground">
                          #{chk.stepIndex}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{chk.taskId}</TableCell>
                        <TableCell className="text-primary">{chk.stageId}</TableCell>
                        <TableCell className="max-w-[240px] truncate text-foreground">
                          {chk.idempotencyKey}
                        </TableCell>
                        <TableCell>
                          {chk.externalSideEffectDone ? (
                            <span className="text-signal-pass">Locked</span>
                          ) : (
                            <span className="text-muted-foreground">No</span>
                          )}
                        </TableCell>
                        <TableCell className="text-[11px] tabular-nums text-muted-foreground">
                          {chk.committedAt}
                        </TableCell>
                      </TableRow>
                      {isExpanded ? (
                        <TableRow className="border-border/70 bg-terminal/60 hover:bg-terminal/60">
                          <TableCell colSpan={7} className="p-4">
                            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                              <span>{chk.note}</span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopyJson(chk);
                                }}
                                className="h-7 gap-1.5 text-[11px]"
                              >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                Copy JSON
                              </Button>
                            </div>
                            <pre className="max-h-56 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-foreground">
                              {JSON.stringify(chk, null, 2)}
                            </pre>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
