import { createFileRoute } from "@tanstack/react-router";
import { Copy, Download, FileJson } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { MorningReportCard } from "@/components/dashboard/MorningReportCard";
import { Button } from "@/components/ui/button";
import { buildNightShiftLogText, buildRunSummaryJson } from "@/lib/runner-client";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [{ title: "Morning Report — Night Crew Workspace" }],
  }),
  component: MorningReportPage,
});

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function MorningReportPage() {
  const { config, runState } = useMission();
  const [viewMode, setViewMode] = useState<"triage" | "markdown">("triage");

  const markdownReport = [
    `# Morning Report — ${runState.runId}`,
    `- Repository: ${runState.githubRepo || config.githubRepo || "not configured"}`,
    `- SonarQube Project: ${runState.sonarProjectKey || config.sonarProjectKey || "not configured"}`,
    `- Status: ${runState.status}`,
    `- Overnight Window: ${runState.elapsedHours.toFixed(2)}h / ${runState.targetHours.toFixed(1)}h`,
    `- Quality Gate: ${runState.metrics.qualityGateBefore} -> ${runState.metrics.qualityGateAfter}`,
    `- Crash Recoveries: ${runState.crashCount} (Duplicate PRs Prevented: ${runState.duplicatePrsPrevented})`,
    `- Spend: $${runState.estimatedCostUsd.toFixed(4)} / $${runState.budgetCapUsd.toFixed(2)}`,
    "",
    "## Verified Pull Requests (Ready for Review)",
    ...(runState.tasks.filter((t) => t.outcome === "pr_opened").length
      ? runState.tasks
          .filter((t) => t.outcome === "pr_opened")
          .map(
            (t) =>
              `- PR ${t.prNumber ? `#${t.prNumber}` : "opened"}: ${t.rule} (${t.filePath}) — ${t.title} [${t.prUrl ?? t.branchName}]`,
          )
      : ["- None opened yet."]),
    "",
    "## Needs Human Review",
    ...(runState.tasks.filter((t) => t.outcome === "needs_human_review").length
      ? runState.tasks
          .filter((t) => t.outcome === "needs_human_review")
          .map(
            (t) => `- ${t.rule} (${t.filePath}): ${t.failureReason ?? "Exhausted retry budget."}`,
          )
      : ["- None escalated."]),
    "",
    "## Protected Path Exclusions",
    ...(runState.tasks.filter((t) => t.outcome === "skipped").length
      ? runState.tasks
          .filter((t) => t.outcome === "skipped")
          .map((t) => `- ${t.rule} (${t.filePath}): ${t.skipReason ?? "Skipped"}`)
      : ["- None."]),
  ].join("\n");

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownReport);
      toast.success("Copied Markdown Morning Report to clipboard.");
    } catch {
      toast.error("Clipboard write blocked by browser permissions.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Morning Report &amp; PR Triage
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review-ready pull requests, honest failure escalations, and protected paths left
            untouched.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-md border border-border bg-terminal p-0.5 font-mono text-xs"
            role="tablist"
            aria-label="Report format"
          >
            {(
              [
                { id: "triage", label: "Triage Deck" },
                { id: "markdown", label: "Markdown" },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    "relative cursor-pointer rounded px-2.5 py-1 transition-colors",
                    active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="report-view-tab"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded bg-accent"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopyMarkdown}
            className="gap-1.5"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy Markdown
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              triggerDownload("night-shift.log", buildNightShiftLogText(runState), "text/plain")
            }
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            night-shift.log
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              triggerDownload(
                "run-summary.json",
                buildRunSummaryJson(runState, config),
                "application/json",
              )
            }
            className="gap-1.5"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            run-summary.json
          </Button>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {viewMode === "triage" ? (
          <motion.div
            key="report-triage"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <MorningReportCard state={runState} config={config} />
          </motion.div>
        ) : (
          <motion.pre
            key="report-markdown"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-x-auto rounded-lg border border-border bg-terminal p-5 font-mono text-xs leading-relaxed text-foreground"
          >
            {markdownReport}
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  );
}
