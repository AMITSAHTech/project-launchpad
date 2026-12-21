import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  GitPullRequest,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { PIPELINE_STAGES } from "@/lib/pipeline-stages";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Night Crew — Autonomous Overnight Tech-Debt Remediation" },
      {
        name: "description",
        content:
          "Production multi-agent remediation runtime powered by Omega (@future-agi/omega-core), headless Tirion CLI, and SonarQube Cloud quality gates.",
      },
    ],
  }),
  component: LandingPage,
});

const ARCHITECTURE_VIEWS = [
  {
    id: "worktree",
    tab: "Branch Isolation",
    badge: "POLICY ENFORCED",
    badgeTone: "pass" as const,
    heading: "Isolated Git Worktrees Per Task",
    summary:
      "Each remediation task checks out a dedicated night-shift/* branch inside an isolated git worktree directory. The base branch is guarded and never modified directly.",
    lines: [
      "git worktree add -b night-shift/<rule>-<key> runs/worktrees/<taskId> main",
      "tirion -C <worktreePath> --mode build --access workspace --format result-json",
      "npm test   # executed strictly inside <worktreePath>",
      "sonar-scanner -Dsonar.branch.name=night-shift/<rule>-<key>",
      "gh pr create --base main --head night-shift/<rule>-<key>   # review-only",
    ],
    footer: "Auto-merge is disabled. A human always reviews diffs and checks before merging.",
  },
  {
    id: "boundary",
    tab: "Safety Boundary",
    badge: "ZERO TOKENS SPENT",
    badgeTone: "warn" as const,
    heading: "Deterministic Path & Rule Exclusions",
    summary:
      "Before any worker process launches, the Scope Planner rejects findings touching sensitive paths or outside the allowlisted Sonar rule prefixes.",
    lines: [
      "blocked_paths:  auth, payment, billing, infra, secrets, migrations, .env*",
      "allowed_rules:  typescript:S*, javascript:S*, python:S*, common-*",
      "retry_policy:   bounded MAX_RETRIES (default 3) -> escalate to human review",
      "budget_guard:   hard MODEL_SPEND_CEILING_USD stops new work cleanly",
      "secret_filter:  ghp_, github_pat_, sk-, sqp_, Bearer tokens redacted in logs",
    ],
    footer: "Skipped items and retry failures are recorded honestly in runs/morning-report.md.",
  },
];

function LandingPage() {
  const { connectionStatus, hasLiveData, runState } = useMission();
  const [selectedStageIdx, setSelectedStageIdx] = useState(0);
  const [selectedArchId, setSelectedArchId] = useState(ARCHITECTURE_VIEWS[0]?.id ?? "worktree");

  const activeStage = PIPELINE_STAGES[selectedStageIdx] ?? PIPELINE_STAGES[0];
  const activeArch =
    ARCHITECTURE_VIEWS.find((view) => view.id === selectedArchId) ?? ARCHITECTURE_VIEWS[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card">
              <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-foreground">Night Crew</span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-6 text-sm md:flex"
          >
            <a
              href="#workflow"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Architecture
            </a>
            <a
              href="#boundaries"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Safety Model
            </a>
            <a
              href="#operations"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Runbooks
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded border px-2 py-1 font-mono text-[11px] sm:inline-flex",
                connectionStatus === "connected"
                  ? "border-signal-pass/40 bg-signal-pass/10 text-signal-pass"
                  : "border-border bg-card text-muted-foreground",
              )}
            >
              {connectionStatus === "connected" ? (
                <Wifi className="h-3 w-3" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3" aria-hidden="true" />
              )}
              {connectionStatus === "connected"
                ? `Live · ${runState.status}`
                : connectionStatus === "awaiting_run"
                  ? "Runner ready"
                  : "Runner offline"}
            </span>
            <Button asChild size="sm" className="gap-1.5">
              <Link to="/overview">
                Open Mission Control
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
            <div className="min-w-0 space-y-6">
              <h1 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
                Autonomous overnight tech-debt remediation, built for real repositories.
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
                Night Crew orchestrates <span className="font-mono text-foreground">Omega</span>{" "}
                multi-agent roles, executes headless{" "}
                <span className="font-mono text-foreground">tirion</span> edits inside isolated git
                worktrees, and verifies every change against{" "}
                <span className="font-mono text-foreground">SonarQube Cloud</span> before opening a
                review-only pull request.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg" className="gap-2">
                  <Link to="/overview">
                    {hasLiveData ? "Open Live Run" : "Open Mission Control"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/settings">Connect External Runner</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-signal-pass" aria-hidden="true" />
                  Unchanged Quality Gate
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Isolated Git Worktrees
                </span>
                <span className="flex items-center gap-1.5">
                  <GitPullRequest className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                  No Fabricated Telemetry
                </span>
              </div>
            </div>

            {activeStage ? (
              <div className="min-w-0 rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border bg-terminal/65 px-4 py-2.5">
                  <div className="flex items-center gap-2 font-mono text-xs text-foreground">
                    <Terminal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Omega Runtime Pipeline</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    @future-agi/omega-core
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Pipeline architecture stages"
                  className="grid grid-cols-3 gap-1 border-b border-border bg-terminal/40 p-2 sm:grid-cols-6"
                >
                  {PIPELINE_STAGES.map((stage, idx) => {
                    const isSelected = idx === selectedStageIdx;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setSelectedStageIdx(idx)}
                        className={cn(
                          "relative cursor-pointer rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors",
                          isSelected
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {isSelected ? (
                          <motion.span
                            layoutId="landing-stage-pill"
                            transition={{ type: "spring", stiffness: 360, damping: 30 }}
                            className="absolute inset-0 rounded border border-primary/40 bg-accent"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="relative z-10 block text-[10px] text-primary">
                          {stage.stepNumber}
                        </span>
                        <span className="relative z-10 block truncate font-medium">
                          {stage.title.split(" ")[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeStage.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4 p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          Stage {activeStage.stepNumber} · {activeStage.agent}
                        </div>
                        <h2 className="mt-0.5 text-base font-semibold text-foreground">
                          {activeStage.title}
                        </h2>
                      </div>
                      <span className="rounded bg-terminal px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {hasLiveData && runState.currentStage === activeStage.id
                          ? "Active now"
                          : "Live runtime"}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {activeStage.description}
                    </p>

                    <div className="rounded-md border border-border bg-terminal p-3.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                      This web dashboard is strictly a read-only operator viewer connected to{" "}
                      <span className="text-foreground">tech-debt-night-crew</span> via{" "}
                      <span className="text-primary">GET /run-state</span>. Zero demo data or
                      browser simulation runs here.
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        </section>

        <section id="workflow" className="border-t border-border bg-card/35 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Six bounded stages from SonarQube finding to pull request
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                The external CLI runtime owns git worktrees, credentials, retries, and atomic
                checkpointing. This web application strictly reads persisted telemetry.
              </p>
            </div>

            <ol className="mt-10 divide-y divide-border border-y border-border">
              {PIPELINE_STAGES.map((stage) => (
                <li
                  key={stage.id}
                  className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[80px_240px_1fr] sm:items-baseline sm:gap-6"
                >
                  <div className="font-mono text-sm font-semibold tabular-nums text-primary">
                    {stage.stepNumber}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-foreground">{stage.title}</h3>
                    <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {stage.agent}
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {stage.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="boundaries" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Engineering boundaries designed for unattended execution
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Every safety rule is enforced inside the worker runtime itself: protected path
                rejection, atomic checkpoint writes, idempotent PR checks, and secret redaction.
              </p>

              <div className="flex flex-wrap gap-2 pt-2" role="tablist" aria-label="Safety views">
                {ARCHITECTURE_VIEWS.map((view) => {
                  const active = view.id === selectedArchId;
                  return (
                    <button
                      key={view.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedArchId(view.id)}
                      className={cn(
                        "relative cursor-pointer rounded-md border border-border px-3 py-2 text-left text-xs font-medium transition-colors",
                        active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="landing-arch-tab"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded-md bg-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="relative z-10">{view.tab}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeArch ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeArch.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="min-w-0 rounded-lg border border-border bg-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-terminal/70 px-4 py-3 font-mono text-xs">
                    <span className="flex items-center gap-2 text-foreground">
                      <GitBranch className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      {activeArch.heading}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold",
                        activeArch.badgeTone === "pass"
                          ? "bg-signal-pass/15 text-signal-pass"
                          : "bg-signal-warn/15 text-signal-warn",
                      )}
                    >
                      {activeArch.badge}
                    </span>
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {activeArch.summary}
                    </p>
                    <div className="overflow-x-auto rounded-md border border-border bg-terminal p-3 font-mono text-[11px] leading-relaxed text-foreground/90">
                      {activeArch.lines.map((line) => (
                        <div key={line} className="whitespace-pre">
                          {line}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-start gap-2 rounded-md border border-border/80 bg-terminal/50 px-3 py-2.5 text-[11px] text-muted-foreground">
                      <ShieldAlert
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{activeArch.footer}</span>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : null}
          </div>
        </section>

        <section id="operations" className="border-t border-border bg-card/35 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-start">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Start the real worker &amp; attach Mission Control
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Run the external Omega + Tirion worker and read-only status server on your host. The
                dashboard updates live as real checkpoints, test outputs, and pull requests commit.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Button asChild>
                  <Link to="/overview">
                    Open Workspace
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/recovery">Crash Recovery Runbook</Link>
                </Button>
              </div>
            </div>

            <pre className="overflow-x-auto rounded-lg border border-border bg-terminal p-5 font-mono text-xs leading-relaxed text-foreground">
              {[
                "# 1. Start the read-only dashboard feed",
                "cd tech-debt-night-crew",
                "npm run status-server",
                "",
                "# 2. Launch the autonomous 6+ hour Omega worker",
                "npm run long-run",
                "",
                "# 3. Verify real crash recovery mid-task",
                "# Stop the process cleanly or forcefully, then restart:",
                "npm run long-run",
              ].join("\n")}
            </pre>
          </div>
        </section>
      </main>
    </div>
  );
}
