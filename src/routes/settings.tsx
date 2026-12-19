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
import { DEFAULT_CLOUD_CONFIG } from "@/lib/mock-run-data";
import type { CloudConfig } from "@/lib/types";
import { useMission } from "@/lib/use-mission";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [{ title: "Settings — Night Crew Workspace" }],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { config, saveConfig, probeLiveRunner, liveReachable, lastLiveSyncAt } = useMission();
  const [draft, setDraft] = useState<CloudConfig>(config);
  const [error, setError] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.githubRepo.includes("/")) {
      setError("GitHub repository must follow owner/repository format.");
      return;
    }
    if (!draft.sonarProjectKey.trim()) {
      setError("SonarQube Cloud project key is required.");
      return;
    }
    if (draft.budgetCapUsd <= 0 || Number.isNaN(draft.budgetCapUsd)) {
      setError("Spend ceiling must be greater than $0.");
      return;
    }
    setError(null);
    saveConfig({
      ...draft,
      maxRetries: Math.min(3, Math.max(1, draft.maxRetries)),
    });
    toast.success("Settings saved.");
  };

  const handleProbe = async () => {
    setProbing(true);
    const ok = await probeLiveRunner();
    setProbing(false);
    if (ok) {
      toast.success("Runner endpoint responded.");
    } else {
      toast.error("Runner endpoint unreachable from browser.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Repository &amp; Runner Settings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure target repository, SonarQube Cloud verification path, spend limits, and external
          worker connection.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card className="border-border bg-card shadow-none">
          <CardHeader className="border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Orchestration Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-mode" className="text-xs">
                    Operation Mode
                  </Label>
                  <Select
                    value={draft.mode}
                    onValueChange={(value: "simulation" | "live") =>
                      setDraft((prev) => ({ ...prev, mode: value }))
                    }
                  >
                    <SelectTrigger id="settings-mode" className="bg-terminal text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border bg-popover text-popover-foreground">
                      <SelectItem value="simulation">Simulated Run (Interactive Demo)</SelectItem>
                      <SelectItem value="live">Live Runner Feed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-verification" className="text-xs">
                    SonarQube Verification Path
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
                      <SelectItem value="cli_mcp">SonarQube CLI / MCP (Free Tier)</SelectItem>
                      <SelectItem value="vortex">Sonar Vortex (Team / Enterprise)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-repo" className="text-xs">
                    GitHub Target Repository
                  </Label>
                  <Input
                    id="settings-repo"
                    value={draft.githubRepo}
                    onChange={(e) => setDraft((prev) => ({ ...prev, githubRepo: e.target.value }))}
                    className="bg-terminal font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-sonar-key" className="text-xs">
                    SonarQube Cloud Project Key
                  </Label>
                  <Input
                    id="settings-sonar-key"
                    value={draft.sonarProjectKey}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, sonarProjectKey: e.target.value }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-endpoint" className="text-xs">
                  External Runner Feed URL
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="settings-endpoint"
                    value={draft.runnerEndpoint}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, runnerEndpoint: e.target.value }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={probing}
                    onClick={handleProbe}
                    className="shrink-0 gap-1.5"
                  >
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                    {probing ? "Checking..." : "Test Connection"}
                  </Button>
                </div>
                {liveReachable !== null ? (
                  <p className="font-mono text-[11px] text-muted-foreground">
                    Status: {liveReachable ? "Connected" : "Unreachable"}
                    {lastLiveSyncAt ? ` · synced ${lastLiveSyncAt}` : ""}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-budget" className="text-xs">
                    Spend Cap (USD)
                  </Label>
                  <Input
                    id="settings-budget"
                    type="number"
                    step="0.5"
                    min="1"
                    value={draft.budgetCapUsd}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        budgetCapUsd: Number(e.target.value) || 0,
                      }))
                    }
                    className="bg-terminal font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-retries" className="text-xs">
                    Max Retries per Issue (1–3)
                  </Label>
                  <Input
                    id="settings-retries"
                    type="number"
                    min="1"
                    max="3"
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
                    setDraft(DEFAULT_CLOUD_CONFIG);
                    saveConfig(DEFAULT_CLOUD_CONFIG);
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
                External Worker Connection
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-xs">
              <p className="leading-relaxed text-muted-foreground">
                The Omega and Tirion CLI worker runs externally on your runner host and keeps API
                credentials off the client.
              </p>
              <pre className="overflow-x-auto rounded-md border border-border bg-terminal p-3 font-mono text-[11px] leading-relaxed text-foreground">
                {[
                  "# Configure credentials on your worker host",
                  "GITHUB_TOKEN=branch_scoped_token",
                  "SONAR_TOKEN=sonarqube_cloud_token",
                  "LLM_API_KEY=provider_key_with_cap",
                  "",
                  "# Start headless overnight worker",
                  "omega run night-shift.ts",
                ].join("\n")}
              </pre>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-none">
            <CardHeader className="border-b border-border pb-4">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Shield className="h-4 w-4 text-signal-pass" aria-hidden="true" />
                Active Safety Policy
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-4 text-xs">
              {[
                "Pull requests never auto-merge into main.",
                "Authentication, payment, and infra files are automatically excluded.",
                `Bounded retry cap (max ${config.maxRetries}) escalates unresolved issues cleanly.`,
                "Credentials remain exclusively on the external worker host.",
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
                Branch-isolated writes require a passing Quality Gate.
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
