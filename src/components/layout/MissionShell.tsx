import { Link, useRouterState } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  FileCheck2,
  GitBranch,
  HardDrive,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Terminal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

interface NavItem {
  to: "/overview" | "/pipeline" | "/recovery" | "/quality-gate" | "/logs" | "/report" | "/settings";
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
  badgeTone?: "default" | "pass" | "warn" | "fail" | "active";
}

function SidebarNavContent({ onNavigate }: { onNavigate?: () => void }) {
  const { connectionStatus, hasLiveData, runState } = useMission();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const prsOpened = runState.tasks.filter((t) => t.outcome === "pr_opened").length;
  const processed = runState.tasks.filter(
    (t) => t.outcome === "pr_opened" || t.outcome === "needs_human_review",
  ).length;
  const actionable = runState.tasks.filter((t) => t.outcome !== "skipped").length;
  const gatePassed = runState.metrics.qualityGateAfter === "OK";

  const operateItems: NavItem[] = [
    {
      to: "/overview",
      label: "Overview",
      icon: LayoutDashboard,
      ...(hasLiveData && runState.status === "running" ? { badge: "LIVE" } : {}),
      badgeTone: "active",
    },
    {
      to: "/pipeline",
      label: "Task Queue",
      icon: GitBranch,
      badge: actionable > 0 ? `${processed}/${actionable}` : "0",
      badgeTone: "default",
    },
    {
      to: "/recovery",
      label: "Crash Recovery",
      icon: HardDrive,
      badge: runState.status === "crashed" ? "HALTED" : `${runState.checkpoints.length}`,
      badgeTone: runState.status === "crashed" ? "fail" : "default",
    },
    {
      to: "/quality-gate",
      label: "Quality Gate",
      icon: ShieldCheck,
      badge: runState.metrics.qualityGateAfter,
      badgeTone: gatePassed
        ? "pass"
        : runState.metrics.qualityGateAfter === "FAILED"
          ? "warn"
          : "default",
    },
    {
      to: "/logs",
      label: "Audit Log",
      icon: Terminal,
      badge: `${runState.logs.length}`,
      badgeTone: "default",
    },
    {
      to: "/report",
      label: "Morning Report",
      icon: FileCheck2,
      ...(prsOpened > 0 ? { badge: `${prsOpened} PRs` } : {}),
      badgeTone: "pass",
    },
  ];

  const systemItems: NavItem[] = [
    {
      to: "/settings",
      label: "Settings",
      icon: Settings2,
      badge:
        connectionStatus === "connected"
          ? "Live"
          : connectionStatus === "awaiting_run"
            ? "Ready"
            : "Offline",
      badgeTone:
        connectionStatus === "connected"
          ? "pass"
          : connectionStatus === "awaiting_run"
            ? "warn"
            : "default",
    },
  ];

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 text-[11px] font-medium text-muted-foreground">{title}</div>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.to || pathname.startsWith(`${item.to}/`);
          return (
            <li key={item.to} className="relative">
              <Link
                to={item.to}
                onClick={onNavigate}
                className={cn(
                  "relative flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="mission-sidebar-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.8 }}
                    className="absolute inset-0 rounded-lg bg-accent"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10 flex items-center gap-2.5 truncate">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-primary" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span
                    className={cn(
                      "relative z-10 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                      item.badgeTone === "pass" && "bg-signal-pass/15 text-signal-pass",
                      item.badgeTone === "warn" && "bg-signal-warn/15 text-signal-warn",
                      item.badgeTone === "fail" && "bg-signal-fail/20 text-signal-fail",
                      item.badgeTone === "active" && "bg-signal-active/15 text-signal-active",
                      (!item.badgeTone || item.badgeTone === "default") &&
                        "bg-terminal text-muted-foreground",
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-muted/40"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-terminal">
            <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-foreground">
              Night Crew
            </div>
            <div className="truncate text-[11px] text-muted-foreground">Omega · Tirion · Sonar</div>
          </div>
        </Link>

        <nav aria-label="Workspace navigation" className="space-y-5">
          {renderGroup("Workspace", operateItems)}
          {renderGroup("System", systemItems)}
        </nav>
      </div>

      <div className="border-t border-border/80 pt-3 text-xs text-muted-foreground">
        <div className="font-medium text-foreground">Branch-Isolated Policy</div>
        <p className="mt-1 text-[11px] leading-relaxed">
          All patches run in isolated git worktrees. Base branch is never modified automatically.
        </p>
      </div>
    </div>
  );
}

export function MissionShell({ children }: { children: ReactNode }) {
  const { config, runState, connectionStatus, connectionError, hasLiveData, refreshNow } =
    useMission();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (pathname === "/") {
    return <>{children}</>;
  }

  const progressPct =
    runState.targetHours > 0
      ? Math.min(100, Math.round((runState.elapsedHours / runState.targetHours) * 100))
      : 0;
  const isCrashed = runState.status === "crashed";
  const repoLabel = runState.githubRepo || config.githubRepo || "no repository set";

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshNow();
    setRefreshing(false);
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-60 shrink-0 border-r border-border bg-sidebar p-4 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <SidebarNavContent />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-3">
              <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 shrink-0 lg:hidden"
                    aria-label="Open navigation menu"
                  >
                    <Menu className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-72 border-border bg-sidebar p-4">
                  <SheetHeader className="sr-only">
                    <SheetTitle>Workspace Navigation</SheetTitle>
                    <SheetDescription>Navigate Night Crew workspace</SheetDescription>
                  </SheetHeader>
                  <SidebarNavContent onNavigate={() => setMobileNavOpen(false)} />
                </SheetContent>
              </Sheet>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-mono font-medium text-foreground">{runState.runId}</span>
                <span className="text-muted-foreground">/</span>
                <span className="hidden font-mono text-muted-foreground sm:inline">
                  {repoLabel}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold",
                    connectionStatus === "connected" &&
                      "border-signal-pass/40 bg-signal-pass/10 text-signal-pass",
                    connectionStatus === "awaiting_run" &&
                      "border-primary/40 bg-primary/10 text-primary",
                    (connectionStatus === "unreachable" || connectionStatus === "connecting") &&
                      "border-border bg-terminal text-muted-foreground",
                  )}
                >
                  {connectionStatus === "connected" ? (
                    <Wifi className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <WifiOff className="h-3 w-3" aria-hidden="true" />
                  )}
                  {connectionStatus === "connected"
                    ? "Live Connected"
                    : connectionStatus === "awaiting_run"
                      ? "Runner Ready (No Run Yet)"
                      : connectionStatus === "connecting"
                        ? "Connecting"
                        : "Runner Offline"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={refreshing}
                className="gap-1.5"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
                  aria-hidden="true"
                />
                {refreshing ? "Refreshing..." : "Refresh Feed"}
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link to="/settings">Configure Runner</Link>
              </Button>
            </div>
          </div>

          <div className="border-t border-border/70 bg-terminal/75">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-1.5 text-xs sm:px-6">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px]">
                <span className="flex items-center gap-1.5">
                  <Activity
                    className={cn(
                      "h-3.5 w-3.5",
                      hasLiveData && runState.status === "running" && "text-primary",
                      runState.status === "crashed" && "text-signal-fail",
                      runState.status === "completed" && "text-signal-pass",
                      (!hasLiveData ||
                        runState.status === "idle" ||
                        runState.status === "paused") &&
                        "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  <span
                    className={cn(
                      "font-semibold uppercase",
                      hasLiveData && runState.status === "running" && "text-primary",
                      runState.status === "crashed" && "text-signal-fail",
                      runState.status === "completed" && "text-signal-pass",
                      (!hasLiveData ||
                        runState.status === "idle" ||
                        runState.status === "paused") &&
                        "text-foreground",
                    )}
                  >
                    {runState.status}
                  </span>
                </span>

                <span className="tabular-nums text-muted-foreground">
                  Window:{" "}
                  <span className="text-foreground">
                    {runState.elapsedHours.toFixed(2)}h / {runState.targetHours.toFixed(1)}h
                  </span>
                </span>

                <span className="tabular-nums text-muted-foreground">
                  Spend:{" "}
                  <span className="text-foreground">
                    ${runState.estimatedCostUsd.toFixed(2)} / ${runState.budgetCapUsd.toFixed(2)}
                  </span>
                </span>

                <span className="tabular-nums text-muted-foreground">
                  Checkpoints:{" "}
                  <span className="text-foreground">{runState.checkpoints.length}</span>
                </span>

                {runState.pid ? (
                  <span className="tabular-nums text-muted-foreground">
                    PID: <span className="text-foreground">{runState.pid}</span>
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {progressPct}%
                </span>
                <div className="w-24">
                  <Progress value={progressPct} aria-label="Overnight shift progress" />
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <AnimatePresence initial={false}>
            {isCrashed ? (
              <motion.div
                key="mission-crash-banner"
                role="alert"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mb-6 flex flex-col justify-between gap-3 rounded-lg border border-signal-fail/50 bg-signal-fail/10 p-3.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-signal-fail"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="font-semibold text-foreground">
                      Worker Process Interrupted ({runState.checkpoints.length} checkpoints
                      persisted)
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      Last recorded stage{" "}
                      <span className="font-mono text-foreground">{runState.currentStage}</span>.{" "}
                      {runState.checkpoints.at(-1)?.note ??
                        "Restart npm run long-run inside tech-debt-night-crew to resume safely."}
                    </p>
                  </div>
                </div>
                <Button asChild type="button" variant="outline" size="sm" className="shrink-0">
                  <Link to="/recovery">Open Recovery Ledger</Link>
                </Button>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {connectionStatus === "unreachable" ? (
            <div
              role="status"
              className="mb-6 flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3.5 text-xs sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-foreground">
                    External Status Server Offline
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    No response from{" "}
                    <span className="font-mono text-foreground">{config.runnerEndpoint}</span>
                    {connectionError ? ` (${connectionError})` : ""}. Start the read-only feed with{" "}
                    <code className="rounded bg-terminal px-1.5 py-0.5 font-mono text-foreground">
                      npm run status-server
                    </code>{" "}
                    inside <span className="font-mono text-foreground">tech-debt-night-crew</span>.
                  </p>
                </div>
              </div>
              <Button asChild type="button" variant="outline" size="sm" className="shrink-0">
                <Link to="/settings">Runner Settings</Link>
              </Button>
            </div>
          ) : null}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
