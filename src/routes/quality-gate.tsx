import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";

import { SonarMetricsCard } from "@/components/dashboard/SonarMetricsCard";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/quality-gate")({
  head: () => ({
    meta: [{ title: "Quality Gate — Night Crew Workspace" }],
  }),
  component: QualityGatePage,
});

function QualityGatePage() {
  const { config, runState } = useMission();
  const m = runState.metrics;

  const comparisonSeries = [
    {
      metric: "Open Bugs",
      before: m.bugsBefore,
      after: m.bugsAfter,
      max: Math.max(m.bugsBefore, 4),
      unit: "",
      lowerIsBetter: true,
    },
    {
      metric: "Code Smells",
      before: m.codeSmellsBefore,
      after: m.codeSmellsAfter,
      max: Math.max(m.codeSmellsBefore, 24),
      unit: "",
      lowerIsBetter: true,
    },
    {
      metric: "Complexity Hotspots",
      before: m.cognitiveComplexityHotspotsBefore,
      after: m.cognitiveComplexityHotspotsAfter,
      max: Math.max(m.cognitiveComplexityHotspotsBefore, 8),
      unit: "",
      lowerIsBetter: true,
    },
    {
      metric: "Duplicated Lines Density",
      before: m.duplicatedLinesDensityBefore,
      after: m.duplicatedLinesDensityAfter,
      max: 10,
      unit: "%",
      lowerIsBetter: true,
    },
    {
      metric: "Test Coverage",
      before: m.coveragePercentBefore,
      after: m.coveragePercentAfter,
      max: 100,
      unit: "%",
      lowerIsBetter: false,
    },
  ];

  const hasScan = m.qualityGateBefore !== "UNKNOWN" || m.qualityGateAfter !== "UNKNOWN";
  const gateConditions = [
    {
      label: "New Bugs on Fix Branches",
      threshold: "= 0",
      actual: hasScan ? (m.qualityGateAfter === "OK" ? "0" : `${Math.max(1, m.bugsAfter)}`) : "—",
      ok: hasScan && m.qualityGateAfter === "OK",
    },
    {
      label: "Test Coverage on New Code",
      threshold: ">= 80.0%",
      actual: hasScan ? `${m.coveragePercentAfter.toFixed(1)}%` : "—",
      ok: hasScan && m.coveragePercentAfter >= 80,
    },
    {
      label: "Duplicated Lines Density",
      threshold: "<= 3.0%",
      actual: hasScan ? `${m.duplicatedLinesDensityAfter.toFixed(1)}%` : "—",
      ok: hasScan && m.duplicatedLinesDensityAfter <= 3.0,
    },
    {
      label: "Maintainability Rating",
      threshold: "A",
      actual: hasScan ? (m.qualityGateAfter === "OK" ? "A" : "B") : "—",
      ok: hasScan && m.qualityGateAfter === "OK",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          SonarQube Quality Gate
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Unweakened Sonar way gate enforcement: pull requests only open after tests pass and branch
          verification returns OK.
        </p>
      </div>

      {/* Sonar way Gate Conditions Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-lg border border-border bg-card lg:grid-cols-4 lg:divide-y-0">
        {gateConditions.map((cond) => (
          <div key={cond.label} className="space-y-1.5 px-5 py-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{cond.label}</span>
              {cond.ok ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-signal-pass"
                  aria-hidden="true"
                />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              )}
            </div>
            <div className="flex items-baseline justify-between font-mono text-sm">
              <span className={cn("font-semibold", cond.ok ? "text-signal-pass" : "text-primary")}>
                {cond.actual}
              </span>
              <span className="text-[11px] text-muted-foreground">target {cond.threshold}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SonarMetricsCard
          metrics={m}
          sonarProjectKey={runState.sonarProjectKey || config.sonarProjectKey}
        />

        <Card className="border-border bg-card shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold text-foreground">
                Before vs. After Issue Reduction
              </CardTitle>
              <Badge variant="outline" className="font-mono text-[11px]">
                Sonar way
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-signal-fail/80" />
                Baseline
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-signal-pass" />
                Current Verified
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {comparisonSeries.map((row) => {
              const beforePct = Math.min(100, Math.round((row.before / row.max) * 100));
              const afterPct = Math.min(100, Math.round((row.after / row.max) * 100));
              const improved = row.lowerIsBetter ? row.after < row.before : row.after > row.before;

              return (
                <div key={row.metric} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{row.metric}</span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-muted-foreground">
                      <span>
                        {row.before}
                        {row.unit}
                      </span>
                      <ArrowRight className="h-3 w-3 text-muted-foreground/70" aria-hidden="true" />
                      <span
                        className={cn(
                          "font-semibold",
                          improved ? "text-signal-pass" : "text-foreground",
                        )}
                      >
                        {row.after}
                        {row.unit}
                      </span>
                    </span>
                  </div>
                  <div className="space-y-1 rounded-md border border-border/70 bg-terminal p-2">
                    <div className="flex items-center gap-2">
                      <span className="w-12 shrink-0 font-mono text-[10px] text-muted-foreground">
                        Before
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted/60">
                        <motion.div
                          initial={false}
                          animate={{ scaleX: beforePct / 100 }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full w-full origin-left rounded-full bg-signal-fail/80"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-12 shrink-0 font-mono text-[10px] text-muted-foreground">
                        After
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted/60">
                        <motion.div
                          initial={false}
                          animate={{ scaleX: afterPct / 100 }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                          className={cn(
                            "h-full w-full origin-left rounded-full",
                            improved ? "bg-signal-pass" : "bg-primary",
                          )}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card className="border-border bg-card shadow-none">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-signal-pass" aria-hidden="true" />
              Rule Verification Matrix
            </CardTitle>
            <span className="font-mono text-xs text-muted-foreground">{m.verificationPath}</span>
          </div>
        </CardHeader>
        <CardContent className="pt-2">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="font-mono text-xs">Sonar Rule</TableHead>
                <TableHead className="font-mono text-xs">Category</TableHead>
                <TableHead className="font-mono text-xs">Location</TableHead>
                <TableHead className="font-mono text-xs">Decision</TableHead>
                <TableHead className="font-mono text-xs">Branch</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runState.tasks.map((task) => (
                <TableRow key={task.id} className="border-border/70 font-mono text-xs">
                  <TableCell className="font-semibold text-primary">{task.rule}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {task.type} · {task.severity}
                  </TableCell>
                  <TableCell className="text-foreground">
                    {task.filePath}:{task.line}
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-semibold",
                        task.outcome === "pr_opened" && "bg-signal-pass/15 text-signal-pass",
                        task.outcome === "needs_human_review" && "bg-primary/15 text-primary",
                        task.outcome === "skipped" && "bg-terminal text-muted-foreground",
                        (task.outcome === "queued" || task.outcome === "in_progress") &&
                          "bg-terminal text-foreground",
                      )}
                    >
                      {task.outcome === "pr_opened"
                        ? "GATE OK"
                        : task.outcome === "needs_human_review"
                          ? "ESCALATED"
                          : task.outcome === "skipped"
                            ? "PROTECTED"
                            : "PENDING"}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{task.branchName}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
