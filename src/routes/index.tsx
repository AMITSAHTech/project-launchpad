import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  GitPullRequest,
  Lock,
  Moon,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { PIPELINE_STAGES } from "@/lib/mock-run-data";
import type { PipelineStageId } from "@/lib/types";
import { useMission } from "@/lib/use-mission";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Night Crew — Autonomous Overnight Tech-Debt Remediation" },
      {
        name: "description",
        content:
          "Autonomous overnight remediation that scouts SonarQube issues, isolates single-file fixes on branches, verifies quality gates, and recovers cleanly from mid-run crashes.",
      },
    ],
  }),
  component: LandingPage,
});

const STAGE_PREVIEW_DETAILS: Record<
  PipelineStageId,
  {
    command: string;
    artifact: string;
    statusLabel: string;
    tone: "pass" | "active" | "warn";
  }
> = {
  schedule: {
    command: "night-crew run --window 6h --budget-cap 6.00",
    artifact: "run_id: run-20261218-01 · branch guard: main locked",
    statusLabel: "Window armed",
    tone: "active",
  },
  scout: {
    command: "sonar-scout fetch --types CODE_SMELL,BUG,FLAKY_TEST",
    artifact: "5 findings indexed across billing, webhook, csv, cron, auth",
    statusLabel: "5 candidates",
    tone: "active",
  },
  planner: {
    command: "scope-planner rank --exclude 'src/auth/**,src/payments/**'",
    artifact: "4 low-risk tasks queued · 1 auth boundary task skipped safely",
    statusLabel: "Scope locked",
    tone: "pass",
  },
  tirion: {
    command: "tirion patch --branch fix/sonar-s3776-invoice-calculator --single-file",
    artifact: "applied +18 / -27 lines in src/billing/invoice-calculator.ts",
    statusLabel: "Isolated diff",
    tone: "active",
  },
  verifier: {
    command: "vitest run && sonar-scanner -Dsonar.branch.name=fix/sonar-s3776",
    artifact: "14/14 unit tests pass · complexity 19 -> 8 · Quality Gate OK",
    statusLabel: "Gate OK",
    tone: "pass",
  },
  reporter: {
    command: "gh pr create --base main --head fix/sonar-s3776-invoice-calculator",
    artifact: "idempotency lock saved -> PR #101 ready for morning triage",
    statusLabel: "PR #101 opened",
    tone: "pass",
  },
};

const DIFF_SHOWCASE_ITEMS = [
  {
    id: "diff-pr-101",
    tab: "PR #101 · Single-File Fix",
    badge: "GATE: OK",
    badgeTone: "pass" as const,
    branch: "fix/sonar-s3776-invoice-calculator",
    filePath: "src/billing/invoice-calculator.ts",
    summary:
      "Cognitive complexity reduced from 19 to 8 by extracting applyTierDiscount(). Branch verified against Vitest and SonarQube.",
    idempotencyKey: "run-20261218-01:task-01:pr",
    lockNote: "External write locked after PR #101 creation — safe across crash restarts.",
    lines: [
      {
        kind: "context",
        text: "@@ -138,14 +138,9 @@ export function calculateInvoiceTotal(invoice: Invoice) {",
      },
      {
        kind: "remove",
        text: "-  if (invoice.tier === 'enterprise' && invoice.annual && !invoice.exempt) {",
      },
      {
        kind: "remove",
        text: "-    if (invoice.subtotal > 5000) discount = invoice.subtotal * 0.14;",
      },
      {
        kind: "remove",
        text: "-    else if (invoice.subtotal > 1000) discount = invoice.subtotal * 0.08;",
      },
      { kind: "remove", text: "-  }" },
      { kind: "add", text: "+  const discount = applyTierDiscount(invoice);" },
      { kind: "context", text: "   return roundCurrency(invoice.subtotal - discount + tax);" },
      { kind: "add", text: "+}" },
      { kind: "add", text: "+function applyTierDiscount(invoice: Invoice): number {" },
      {
        kind: "add",
        text: "+  if (invoice.tier !== 'enterprise' || !invoice.annual || invoice.exempt) return 0;",
      },
      {
        kind: "add",
        text: "+  return invoice.subtotal * (invoice.subtotal > 5000 ? 0.14 : invoice.subtotal > 1000 ? 0.08 : 0);",
      },
    ],
  },
  {
    id: "diff-blocked-auth",
    tab: "Policy Guard · Protected Auth",
    badge: "SKIPPED BY POLICY",
    badgeTone: "warn" as const,
    branch: "no-branch-created",
    filePath: "src/auth/jwt-verifier.ts",
    summary:
      "SonarQube flagged typescript:S5659, but the Scope Planner blocked autonomous modification because authentication paths require direct human review.",
    idempotencyKey: "run-20261218-01:task-05:blocked",
    lockNote: "Zero worker tokens spent · zero git worktree created · main untouched.",
    lines: [
      {
        kind: "context",
        text: "policy_rule: protect_critical_paths(['src/auth/**', 'src/payments/**'])",
      },
      { kind: "context", text: "target_file: src/auth/jwt-verifier.ts:41 (typescript:S5659)" },
      { kind: "remove", text: "- autonomous_patch: DENIED (blastRadius = 'blocked')" },
      { kind: "add", text: "+ escalation_action: logged to Morning Report with manual context" },
      { kind: "add", text: "+ branch_isolation: bypassed (0 files touched, 0 tokens billed)" },
    ],
  },
];

function LandingPage() {
  const { runState } = useMission();
  const isRunning = runState.status === "running";
  const [selectedStageIdx, setSelectedStageIdx] = useState(3);
  const [autoLoop, setAutoLoop] = useState(true);
  const [selectedDiffId, setSelectedDiffId] = useState(DIFF_SHOWCASE_ITEMS[0]?.id ?? "diff-pr-101");

  useEffect(() => {
    if (!autoLoop) return;
    const timer = window.setInterval(() => {
      setSelectedStageIdx((prev) => (prev + 1) % PIPELINE_STAGES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [autoLoop]);

  const activeStage = PIPELINE_STAGES[selectedStageIdx] ?? PIPELINE_STAGES[0];
  const stageDetail = activeStage
    ? (STAGE_PREVIEW_DETAILS[activeStage.id] ?? STAGE_PREVIEW_DETAILS.schedule)
    : STAGE_PREVIEW_DETAILS.schedule;
  const activeDiff =
    DIFF_SHOWCASE_ITEMS.find((item) => item.id === selectedDiffId) ?? DIFF_SHOWCASE_ITEMS[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Minimal Top Bar */}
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
              How It Works
            </a>
            <a
              href="#isolation"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Branch Proof
            </a>
            <a
              href="#safety"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Crash Safety
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/recovery">Crash Demo</Link>
            </Button>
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
        {/* Hero + Interactive 6-Stage Loop Preview */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
            <div className="min-w-0 space-y-6">
              <h1 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
                Overnight tech-debt cleanup you can actually wake up to.
              </h1>

              <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
                Night Crew pairs SonarQube static analysis with bounded single-file patches on
                isolated branches. Nothing reaches{" "}
                <span className="font-mono text-foreground">main</span> until your tests and quality
                gate pass—and mid-run crashes resume without duplicate pull requests.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg" className="gap-2">
                  <Link to="/overview">
                    {isRunning ? "Return to Live Run" : "Open Mission Control"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/recovery">Try Pull-the-Plug Recovery</Link>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-signal-pass" aria-hidden="true" />
                  Unweakened Quality Gate
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Protected Auth &amp; Infra Paths
                </span>
                <span className="flex items-center gap-1.5">
                  <GitPullRequest className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                  Review-Only PRs
                </span>
              </div>
            </div>

            {/* Live Interactive 6-Stage Loop Preview */}
            {activeStage && stageDetail ? (
              <div className="min-w-0 rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between gap-3 border-b border-border bg-terminal/65 px-4 py-2.5">
                  <div className="flex items-center gap-2 font-mono text-xs text-foreground">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        autoLoop ? "animate-pulse bg-primary" : "bg-muted-foreground",
                      )}
                      aria-hidden="true"
                    />
                    <span>6-Stage Overnight Loop</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoLoop((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {autoLoop ? (
                      <>
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        Pause Loop
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" aria-hidden="true" />
                        Play Loop
                      </>
                    )}
                  </button>
                </div>

                {/* Stage Selector Strip with layoutId Spring Indicator */}
                <div
                  role="tablist"
                  aria-label="Preview pipeline stages"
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
                        onClick={() => {
                          setAutoLoop(false);
                          setSelectedStageIdx(idx);
                        }}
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
                      <span
                        className={cn(
                          "rounded px-2 py-0.5 font-mono text-[11px] font-semibold",
                          stageDetail.tone === "pass" && "bg-signal-pass/15 text-signal-pass",
                          stageDetail.tone === "active" && "bg-primary/15 text-primary",
                          stageDetail.tone === "warn" && "bg-signal-warn/15 text-signal-warn",
                        )}
                      >
                        {stageDetail.statusLabel}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {activeStage.description}
                    </p>

                    <div className="space-y-2 rounded-md border border-border bg-terminal p-3.5 font-mono text-[11px] leading-relaxed">
                      <div className="overflow-x-auto text-muted-foreground">
                        <span className="text-primary">$</span> {stageDetail.command}
                      </div>
                      <div className="border-t border-border/70 pt-2 text-foreground/90">
                        {stageDetail.artifact}
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        </section>

        {/* Numbered Overnight Workflow Walkthrough (Editorial Rows) */}
        <section id="workflow" className="border-t border-border bg-card/35 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Six bounded stages from finding to pull request
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Each cycle picks one safe single-file target, isolates edits on its own branch, and
                never moves forward without passing automated tests and SonarQube analysis.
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

        {/* Branch Isolation & Diff Proof Showcase */}
        <section id="isolation" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Branch-isolated diffs and unbreakable path boundaries
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Every approved task executes inside a dedicated worktree branch and single-file diff
                budget. Sensitive security paths are filtered out before a single token is spent.
              </p>

              <div
                className="flex flex-wrap gap-2 pt-2"
                role="tablist"
                aria-label="Diff proof cases"
              >
                {DIFF_SHOWCASE_ITEMS.map((item) => {
                  const active = item.id === selectedDiffId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDiffId(item.id)}
                      className={cn(
                        "relative cursor-pointer rounded-md border border-border px-3 py-2 text-left text-xs font-medium transition-colors",
                        active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="landing-diff-tab"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded-md bg-accent"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="relative z-10">{item.tab}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-3 pt-3">
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/pipeline">
                    Explore Task Queue
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/quality-gate">View Quality Gate Metrics</Link>
                </Button>
              </div>
            </div>

            {activeDiff ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeDiff.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="min-w-0 rounded-lg border border-border bg-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-terminal/70 px-4 py-3 font-mono text-xs">
                    <span className="flex items-center gap-2 truncate text-foreground">
                      <GitBranch className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate">{activeDiff.branch}</span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold",
                        activeDiff.badgeTone === "pass"
                          ? "bg-signal-pass/15 text-signal-pass"
                          : "bg-signal-warn/15 text-signal-warn",
                      )}
                    >
                      {activeDiff.badge}
                    </span>
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    <div className="space-y-1">
                      <div className="font-mono text-xs text-primary">{activeDiff.filePath}</div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {activeDiff.summary}
                      </p>
                    </div>

                    <div className="overflow-x-auto rounded-md border border-border bg-terminal p-3 font-mono text-[11px] leading-relaxed">
                      {activeDiff.lines.map((line, index) => (
                        <div
                          key={`${activeDiff.id}-${index}`}
                          className={cn(
                            "whitespace-pre",
                            line.kind === "remove" && "text-signal-fail",
                            line.kind === "add" && "text-signal-pass",
                            line.kind === "context" && "text-muted-foreground",
                          )}
                        >
                          {line.text}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-start gap-2 rounded-md border border-border/80 bg-terminal/50 px-3 py-2.5 text-[11px] text-muted-foreground">
                      <ShieldAlert
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-mono text-foreground">
                          {activeDiff.idempotencyKey}
                        </span>
                        {" — "}
                        {activeDiff.lockNote}
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            ) : null}
          </div>
        </section>

        {/* Crash Safety & Honest Boundaries */}
        <section id="safety" className="border-t border-border bg-card/30 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-start">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                Designed to survive a sudden power cut at 3:00 AM
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Overnight agents fail in predictable ways: hitting rate limits, breaking a test, or
                getting killed mid-flight. Night Crew writes an atomic checkpoint after every step
                and checks deterministic idempotency keys before opening any pull request.
              </p>
              <div className="pt-2">
                <Button asChild variant="outline" className="gap-2">
                  <Link to="/recovery">
                    Inspect Crash Recovery Bench
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>

            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              <li className="flex items-start gap-3 p-4">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-signal-pass"
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    Bounded Retries &amp; Honest Escalation
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    If a fix fails verification within the retry budget, it escalates to Needs Human
                    Review instead of forcing a green check or modifying main.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 p-4">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    Protected Security Boundaries
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Authentication, payment, and infrastructure paths are excluded automatically by
                    the scope planner before any edit runs.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 p-4">
                <GitPullRequest
                  className="mt-0.5 h-4 w-4 shrink-0 text-foreground"
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    Zero Duplicate Pull Requests
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Restarting after a kill checks already-locked external writes so completed
                    branches and PRs are never recreated.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </section>

        {/* Bottom Workspace Entry */}
        <section className="border-t border-border bg-card/45 py-14">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                Inspect the live workspace
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Step through the remediation queue, trigger a crash mid-step, and export the morning
                evidence bundle.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="gap-2">
                <Link to="/overview">
                  Open Mission Control
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/recovery">Open Crash Bench</Link>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link to="/report">View Morning Report</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
