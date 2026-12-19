import { ArrowRight, Bug, Code2, Gauge, ShieldAlert, ShieldCheck } from "lucide-react";

import type { SonarMetricsSnapshot } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SonarMetricsCardProps {
  metrics: SonarMetricsSnapshot;
  sonarProjectKey: string;
}

export function SonarMetricsCard({ metrics, sonarProjectKey }: SonarMetricsCardProps) {
  const gatePassed = metrics.qualityGateAfter === "OK";

  const rows = [
    {
      label: "Open Bugs",
      before: metrics.bugsBefore,
      after: metrics.bugsAfter,
      unit: "",
      icon: Bug,
      improved: metrics.bugsAfter < metrics.bugsBefore,
    },
    {
      label: "Code Smells",
      before: metrics.codeSmellsBefore,
      after: metrics.codeSmellsAfter,
      unit: "",
      icon: Code2,
      improved: metrics.codeSmellsAfter < metrics.codeSmellsBefore,
    },
    {
      label: "Complexity Hotspots",
      before: metrics.cognitiveComplexityHotspotsBefore,
      after: metrics.cognitiveComplexityHotspotsAfter,
      unit: "",
      icon: Gauge,
      improved:
        metrics.cognitiveComplexityHotspotsAfter < metrics.cognitiveComplexityHotspotsBefore,
    },
    {
      label: "Test Coverage",
      before: metrics.coveragePercentBefore,
      after: metrics.coveragePercentAfter,
      unit: "%",
      icon: ShieldCheck,
      improved: metrics.coveragePercentAfter > metrics.coveragePercentBefore,
    },
  ];

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2">
          {gatePassed ? (
            <ShieldCheck className="h-4 w-4 text-signal-pass" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
          <div>
            <h2 className="text-sm font-semibold text-foreground">Quality Gate Summary</h2>
            <p className="font-mono text-[11px] text-muted-foreground">{sonarProjectKey}</p>
          </div>
        </div>
        <span className="rounded border border-border bg-terminal px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
          {metrics.verificationPath}
        </span>
      </div>

      {/* Before vs After Gate Verdict */}
      <div className="grid grid-cols-1 divide-y divide-border border-b border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Baseline (main)</div>
          <div className="mt-1 font-mono text-sm font-semibold text-signal-fail">
            GATE: {metrics.qualityGateBefore}
          </div>
        </div>
        <div className="px-5 py-3.5">
          <div className="text-[11px] text-muted-foreground">Current Verified (fix branches)</div>
          <div
            className={cn(
              "mt-1 font-mono text-sm font-semibold",
              gatePassed ? "text-signal-pass" : "text-primary",
            )}
          >
            GATE: {metrics.qualityGateAfter}
          </div>
        </div>
      </div>

      {/* Metric deltas list */}
      <ul className="divide-y divide-border">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.label} className="flex items-center justify-between px-5 py-3 text-xs">
              <span className="flex items-center gap-2 font-medium text-foreground">
                <Icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {row.label}
              </span>
              <span className="flex items-center gap-1.5 font-mono tabular-nums">
                <span className="text-muted-foreground">
                  {row.before}
                  {row.unit}
                </span>
                <ArrowRight className="h-3 w-3 text-muted-foreground/70" aria-hidden="true" />
                <span
                  className={cn(
                    "font-semibold",
                    row.improved ? "text-signal-pass" : "text-foreground",
                  )}
                >
                  {row.after}
                  {row.unit}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-terminal/50 px-5 py-2.5 text-[11px] text-muted-foreground">
        <span>
          Duplicated lines:{" "}
          <span className="font-mono text-foreground">
            {metrics.duplicatedLinesDensityBefore}% -&gt; {metrics.duplicatedLinesDensityAfter}%
          </span>
        </span>
        <span className="font-mono text-signal-pass">Auto-merge disabled</span>
      </div>
    </div>
  );
}
