import { Download, FileJson, Search, Terminal as TerminalIcon } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AgentRole, LogSeverity, RunState, RunnerConfig } from "@/lib/types";
import { buildNightShiftLogText, buildRunSummaryJson } from "@/lib/runner-client";
import { cn } from "@/lib/utils";

interface StreamingTerminalProps {
  state: RunState;
  config: RunnerConfig;
  logViewportClassName?: string;
}

const AGENT_FILTERS: Array<"All" | AgentRole> = [
  "All",
  "Orchestrator",
  "Scout",
  "Planner",
  "Tirion",
  "Verifier",
  "Reporter",
];

const SEVERITY_FILTERS: Array<"All" | LogSeverity> = ["All", "INFO", "WARN", "ERROR", "RECOVERY"];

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

export function StreamingTerminal({
  state,
  config,
  logViewportClassName = "h-[320px]",
}: StreamingTerminalProps) {
  const [agentFilter, setAgentFilter] = useState<"All" | AgentRole>("All");
  const [severityFilter, setSeverityFilter] = useState<"All" | LogSeverity>("All");
  const [query, setQuery] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const filteredLogs = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return state.logs.filter((entry) => {
      if (agentFilter !== "All" && entry.agent !== agentFilter) return false;
      if (severityFilter !== "All" && entry.severity !== severityFilter) return false;
      if (!normalizedQuery) return true;
      return (
        entry.message.toLowerCase().includes(normalizedQuery) ||
        entry.taskId.toLowerCase().includes(normalizedQuery) ||
        (entry.metadata?.toLowerCase().includes(normalizedQuery) ?? false)
      );
    });
  }, [state.logs, agentFilter, severityFilter, query]);

  useEffect(() => {
    if (!autoScroll || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
  }, [filteredLogs.length, autoScroll]);

  return (
    <Card className="border-border bg-card shadow-none">
      <CardHeader className="space-y-3 border-b border-border pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <TerminalIcon className="h-4 w-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground">
              Execution Log
            </CardTitle>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {filteredLogs.length} / {state.logs.length} events
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAutoScroll((prev) => !prev)}
              className="h-8 text-xs"
            >
              Auto-scroll: {autoScroll ? "On" : "Off"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                triggerDownload("night-shift.log", buildNightShiftLogText(state), "text/plain")
              }
              className="h-8 gap-1.5 text-xs"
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
                  buildRunSummaryJson(state, config),
                  "application/json",
                )
              }
              className="h-8 gap-1.5 text-xs"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              run-summary.json
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter logs by agent"
          >
            {AGENT_FILTERS.map((agent) => {
              const active = agentFilter === agent;
              return (
                <button
                  key={agent}
                  type="button"
                  onClick={() => setAgentFilter(agent)}
                  className={cn(
                    "relative cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors",
                    active
                      ? "border-primary/60 text-foreground"
                      : "border-border/80 bg-terminal/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="terminal-agent-filter-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-md bg-primary/15"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{agent}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter logs by severity"
            >
              {SEVERITY_FILTERS.map((severity) => (
                <button
                  key={severity}
                  type="button"
                  onClick={() => setSeverityFilter(severity)}
                  className={cn(
                    "cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] transition-colors",
                    severityFilter === severity
                      ? "border-foreground/50 bg-accent text-foreground"
                      : "border-border/80 bg-terminal/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {severity}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search logs or task ID..."
                aria-label="Search audit logs"
                className="h-8 bg-terminal pl-8 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div
          ref={scrollContainerRef}
          role="log"
          aria-live="polite"
          aria-label="Streaming Night Shift execution log"
          className={cn(
            "overflow-y-auto rounded-lg border border-border bg-terminal p-3 font-mono text-xs leading-relaxed",
            logViewportClassName,
          )}
        >
          {filteredLogs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              No log entries match the active filters.
            </div>
          ) : (
            <ul className="space-y-1.5">
              {filteredLogs.map((entry) => (
                <motion.li
                  key={entry.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded px-2 py-1 transition-colors hover:bg-muted/30"
                >
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {entry.timestamp}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded px-1.5 py-0.2 text-[10px] font-semibold uppercase",
                        entry.severity === "INFO" && "bg-primary/15 text-primary",
                        entry.severity === "WARN" && "bg-signal-warn/15 text-signal-warn",
                        entry.severity === "ERROR" && "bg-signal-fail/20 text-signal-fail",
                        entry.severity === "RECOVERY" && "bg-signal-pass/20 text-signal-pass",
                      )}
                    >
                      {entry.severity}
                    </span>
                    <span className="shrink-0 font-semibold text-foreground">[{entry.agent}]</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {entry.taskId}
                    </span>
                    <span className="text-foreground/95">{entry.message}</span>
                  </div>
                  {entry.metadata ? (
                    <div className="mt-0.5 pl-2 text-[11px] text-muted-foreground">
                      ↳ {entry.metadata}
                    </div>
                  ) : null}
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
