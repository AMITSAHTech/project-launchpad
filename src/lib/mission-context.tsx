import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { createInitialRunState, DEFAULT_CLOUD_CONFIG } from "@/lib/mock-run-data";
import {
  advanceRunnerStep,
  loadPersistedCloudConfig,
  loadPersistedRunState,
  persistCloudConfig,
  persistRunState,
  resetRunState,
  resumeFromCheckpoint,
  triggerPullThePlugCrash,
} from "@/lib/runner-engine";
import { parseRunState } from "@/lib/schemas";
import type { CloudConfig, RunState } from "@/lib/types";
import { MissionContext } from "@/lib/use-mission";

export function MissionProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<CloudConfig>(DEFAULT_CLOUD_CONFIG);
  const [runState, setRunState] = useState<RunState>(() =>
    createInitialRunState(DEFAULT_CLOUD_CONFIG),
  );
  const [hydrated, setHydrated] = useState(false);
  const [liveReachable, setLiveReachable] = useState<boolean | null>(null);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);

  useEffect(() => {
    const savedConfig = loadPersistedCloudConfig();
    if (savedConfig) {
      setConfig(savedConfig);
    }
    const savedRun = loadPersistedRunState();
    if (savedRun) {
      setRunState(savedRun);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || config.mode !== "simulation") return;
    persistRunState(runState);
  }, [runState, hydrated, config.mode]);

  useEffect(() => {
    if (!hydrated || config.mode !== "simulation" || runState.status !== "running") {
      return;
    }
    const timer = window.setInterval(() => {
      setRunState((prev) => {
        if (prev.status !== "running") return prev;
        return advanceRunnerStep(prev, config);
      });
    }, 1150);

    return () => window.clearInterval(timer);
  }, [hydrated, config, runState.status]);

  const probeEndpoint = useCallback(async (endpoint: string): Promise<boolean> => {
    try {
      const res = await fetch(endpoint, { method: "GET" });
      if (!res.ok) {
        setLiveReachable(false);
        return false;
      }
      setLiveReachable(true);
      setLastLiveSyncAt(new Date().toISOString());
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const json: unknown = await res.json();
        const validated = parseRunState(json);
        if (validated) {
          setRunState(validated);
        }
      }
      return true;
    } catch {
      setLiveReachable(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!hydrated || config.mode !== "live") {
      setLiveReachable(null);
      return;
    }
    void probeEndpoint(config.runnerEndpoint);
    const timer = window.setInterval(() => {
      void probeEndpoint(config.runnerEndpoint);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hydrated, config.mode, config.runnerEndpoint, probeEndpoint]);

  const probeLiveRunner = useCallback(
    () => probeEndpoint(config.runnerEndpoint),
    [config.runnerEndpoint, probeEndpoint],
  );

  const startOrToggle = () => {
    if (runState.status === "crashed") {
      toast.error("Worker is halted. Resume from the latest checkpoint first.");
      return;
    }
    if (runState.status === "completed") {
      const fresh = resetRunState(config);
      setRunState({ ...fresh, status: "running" });
      toast.success("Started a fresh overnight remediation shift.");
      return;
    }
    if (runState.status === "running") {
      setRunState((prev) => ({ ...prev, status: "paused" }));
      toast.info("Paused shift cleanly at current step.");
      return;
    }
    setRunState((prev) => ({ ...prev, status: "running" }));
  };

  const stepOnce = () => {
    if (runState.status === "crashed") {
      toast.error("Worker halted. Resume from durable checkpoint first.");
      return;
    }
    setRunState((prev) => advanceRunnerStep({ ...prev, status: "paused" }, config));
  };

  const pullThePlug = () => {
    setRunState((prev) => triggerPullThePlugCrash(prev));
    toast.error("Worker killed mid-step. Durable checkpoint preserved.");
  };

  const resume = () => {
    setRunState((prev) => resumeFromCheckpoint(prev));
    toast.success("Resumed from durable checkpoint with zero duplicate pull requests.");
  };

  const reset = () => {
    const fresh = resetRunState(config);
    setRunState(fresh);
    persistRunState(fresh);
    toast.info("Reset shift state to pre-run baseline.");
  };

  const saveConfig = (nextConfig: CloudConfig) => {
    setConfig(nextConfig);
    persistCloudConfig(nextConfig);
    setRunState((prev) => ({
      ...prev,
      budgetCapUsd: nextConfig.budgetCapUsd,
      tasks: prev.tasks.map((task) =>
        task.outcome === "queued" ? { ...task, maxAttempts: nextConfig.maxRetries } : task,
      ),
      metrics: {
        ...prev.metrics,
        verificationPath:
          nextConfig.verificationPath === "vortex"
            ? "Sonar Vortex"
            : "SonarQube CLI / MCP (Free Tier)",
      },
    }));
    toast.success("Configuration saved.");
  };

  return (
    <MissionContext.Provider
      value={{
        config,
        runState,
        hydrated,
        liveReachable,
        lastLiveSyncAt,
        startOrToggle,
        stepOnce,
        pullThePlug,
        resume,
        reset,
        saveConfig,
        probeLiveRunner,
      }}
    >
      {children}
    </MissionContext.Provider>
  );
}
