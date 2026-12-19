import { createFileRoute } from "@tanstack/react-router";

import { StreamingTerminal } from "@/components/dashboard/StreamingTerminal";
import { useMission } from "@/lib/use-mission";

export const Route = createFileRoute("/logs")({
  head: () => ({
    meta: [{ title: "Audit Log — Night Crew Workspace" }],
  }),
  component: LogsPage,
});

function LogsPage() {
  const { config, runState } = useMission();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Audit Log &amp; Evidence Exports
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Append-only ISO-8601 execution log filterable by agent role, severity, and task ID.
        </p>
      </div>

      <StreamingTerminal
        state={runState}
        config={config}
        logViewportClassName="min-h-[420px] h-[54vh]"
      />

      <div className="grid grid-cols-1 divide-y divide-border rounded-lg border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4 text-xs">
          <div className="font-mono font-semibold text-primary">night-shift.log</div>
          <p className="mt-1 text-muted-foreground">
            Chronological log of every agent handoff, verification result, and recovery marker.
          </p>
        </div>
        <div className="p-4 text-xs">
          <div className="font-mono font-semibold text-signal-pass">run-summary.json</div>
          <p className="mt-1 text-muted-foreground">
            Structured manifest of opened PRs, Quality Gate deltas, cost, and checkpoints.
          </p>
        </div>
        <div className="p-4 text-xs">
          <div className="font-mono font-semibold text-foreground">idempotency_key</div>
          <p className="mt-1 text-muted-foreground">
            Deterministic write identifier ensuring crash restarts never open duplicate PRs.
          </p>
        </div>
        <div className="p-4 text-xs">
          <div className="font-mono font-semibold text-foreground">audit_integrity</div>
          <p className="mt-1 text-muted-foreground">
            Entries append in real time and preserve crash-recovery timestamps honestly.
          </p>
        </div>
      </div>
    </div>
  );
}
