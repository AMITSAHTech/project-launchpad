import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Lock, Settings2, Shield, Terminal, Wifi } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_RUNNER_CONFIG } from "@/lib/empty-state";
import type { RunnerConfig } from "@/lib/types";
import { useMission } from "@/lib/use-mission";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [{ title: "Settings — Night Crew Workspace" }],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { config, saveConfig, refreshNow, connectionStatus, connectionError, lastSyncedAt } =
    useMission();
  const [draft, setDraft] = useState<RunnerConfig>(config);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^https?:\/\//.test(draft.runnerEndpoint.trim())) {
      setError("Runner feed URL must start with http:// or https://.");
      return;
    }
    if (draft.githubRepo.trim() && !draft.githubRepo.includes("/")) {
      setError("GitHub repository must follow owner/repository format.");
      return;
    }
    if (draft.budgetCapUsd <= 0 || Number.isNaN(draft.budgetCapUsd)) {
      setError("Spend ceiling must be greater than $0.");
      return;
    }
    setError(null);
    saveConfig({
      ...draft,
      runnerEndpoint: draft.runnerEndpoint.trim(),
      pollIntervalMs: Math.min(60000, Math.max(1000, Math.round(draft.pollIntervalMs))),
      maxRetries: Math.min(5, Math.max(1, Math.round(draft.maxRetries))),
    });
    toast.success("Runner connection settings saved.");
  };

  const handleProbe = async () => {
    setProbing(true);
    const ok = await refreshNow();
    setProbing(false);
    if (ok) {
      toast.success("Runner endpoint responded.");
    } else {
      toast.error("Runner endpoint unreachable.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Runner &amp; Feed Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect this read-only dashboard to your external Omega + Tirion worker feed. API keys
          never enter browser code.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card className="border-border bg-card shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Live Feed Connection
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="settings-endpoint" className="text-xs">
                  External Runner Status URL (GET /run-state)
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="settings-endpoint"
                    value={draft.runnerEndpoint}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, runnerEndpoint: e.target.value }))
                    }
                    placeholder="http://127.0.0.1:8787/run-state"
                    className="bg-terminal font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={probing}
                    onClick={() => void handleProbe()}
                    className="shrink-0 gap-1.5"
                  >
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                    {probing ? "Checking..." : "Test Connection"}
                  </Button>
                </div>
                <p className="font-mono text-[11px] text-muted-foreground">
                  Status: {connectionStatus.replaceAll("_", " ")}
                  {lastSyncedAt ? ` · synced ${lastSyncedAt}` : ""}
                  {connectionError ? ` · ${connectionError}` : ""}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-verification" className="text-xs">
                    Default Verification Path
                  </Label>
                  <Select
                    value={draft.verificationPath}
                    onValueChange={(value: "cli_mcp" | "vortex") =>
                      setDraft((prev) => ({ ...prev, verificationPath: value }))
                    }
                  >
                    <SelectTrigger id="settings-verification" className="bg-terminal text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-popover text-popover-foreground">
                      <SelectItem value="cli_mcp">SonarQube CLI / REST API (Free Tier)</SelectItem>
                      <SelectItem value="vortex">Sonar Vortex (Team / Enterprise)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-poll" className="text-xs">
                    Poll Interval (ms)
                  </Label>
                  <Input
                    id="settings-poll"
                    type="number"
                    min="1000"
                    max="60000"
                    step="500"
                    value={draft.pollIntervalMs}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        pollIntervalMs: Number(e.target.value) || 3000,
                      }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-repo" className="text-xs">
                    GitHub Repository Label (optional)
                  </Label>
                  <Input
                    id="settings-repo"
                    value={draft.githubRepo}
                    placeholder="owner/repository"
                    onChange={(e) => setDraft((prev) => ({ ...prev, githubRepo: e.target.value }))}
                    className="bg-terminal font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-sonar-key" className="text-xs">
                    SonarQube Project Key (optional)
                  </Label>
                  <Input
                    id="settings-sonar-key"
                    value={draft.sonarProjectKey}
                    placeholder="org_project-key"
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, sonarProjectKey: e.target.value }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-budget" className="text-xs">
                    Expected Spend Cap (USD)
                  </Label>
                  <Input
                    id="settings-budget"
                    type="number"
                    step="1"
                    min="1"
                    value={draft.budgetCapUsd}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        budgetCapUsd: Number(e.target.value) || 20,
                      }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-retries" className="text-xs">
                    Max Retries per Issue (1–5)
                  </Label>
                  <Input
                    id="settings-retries"
                    type="number"
                    min="1"
                    max="5"
                    value={draft.maxRetries}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        maxRetries: Number(e.target.value) || 3,
                      }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>
              </div>

              {error ? (
                <p role="alert" className="text-xs font-medium text-signal-fail">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button type="submit">Save Settings</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDraft(DEFAULT_RUNNER_CONFIG);
                    saveConfig(DEFAULT_RUNNER_CONFIG);
                    toast.success("Restored default runner settings.");
                  }}
                >
                  Restore Defaults
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-border bg-card shadow-none">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Terminal className="h-4 w-4 text-primary" aria-hidden="true" />
                Start External Worker Host
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-xs">
              <p className="leading-relaxed text-muted-foreground">
                Credentials stay strictly on your worker host in{" "}
                <span className="font-mono text-foreground">tech-debt-night-crew/.env</span> (never
                committed or sent to the browser).
              </p>
              <pre className="overflow-x-auto rounded-md border border-border bg-terminal p-3 font-mono text-[11px] leading-relaxed text-foreground">
                {[
                  "cd tech-debt-night-crew",
                  "cp .env.example .env",
                  "",
                  "# Terminal 1: read-only dashboard feed",
                  "npm run status-server",
                  "",
                  "# Terminal 2: Omega + Tirion worker",
                  "npm run long-run",
                ].join("\n")}
              </pre>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-none">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Shield className="h-4 w-4 text-signal-pass" aria-hidden="true" />
                Enforced Safety Guarantees
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4 text-xs">
              {[
                "Pull requests never auto-merge into main.",
                "Authentication, payment, billing, infra, migration, and secret paths are blocked.",
                `Bounded retry cap (max ${config.maxRetries}) escalates unresolved issues cleanly.`,
                "Secrets are scrubbed from logs and never exposed to the browser.",
              ].map((rule) => (
                <div
                  key={rule}
                  className="flex items-start gap-2 rounded-md border border-border bg-terminal px-3 py-2"
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal-pass"
                    aria-hidden="true"
                  />
                  <span className="text-foreground/90">{rule}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 pt-1 font-mono text-[11px] text-muted-foreground">
                <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Branch-isolated writes require passing tests and Quality Gate.
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
