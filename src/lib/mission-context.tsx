import { useCallback, useEffect, useState, type ReactNode } from "react";

import { createEmptyRunState, DEFAULT_RUNNER_CONFIG } from "@/lib/empty-state";
import {
  fetchLiveRunState,
  loadPersistedRunnerConfig,
  persistRunnerConfig,
} from "@/lib/runner-client";
import type { RunState, RunnerConfig, RunnerConnectionStatus } from "@/lib/types";
import { MissionContext } from "@/lib/use-mission";

export function MissionProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<RunnerConfig>(DEFAULT_RUNNER_CONFIG);
  const [runState, setRunState] = useState<RunState>(() =>
    createEmptyRunState(DEFAULT_RUNNER_CONFIG),
  );
  const [connectionStatus, setConnectionStatus] = useState<RunnerConnectionStatus>("connecting");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [hasLiveData, setHasLiveData] = useState(false);

  const pollEndpoint = useCallback(async (targetConfig: RunnerConfig): Promise<boolean> => {
    const result = await fetchLiveRunState(targetConfig.runnerEndpoint);
    if (result.status === "connected") {
      setRunState(result.state);
      setConnectionStatus("connected");
      setConnectionError(null);
      setLastSyncedAt(new Date().toISOString());
      setHasLiveData(true);
      return true;
    }

    if (result.status === "awaiting_run") {
      setRunState(createEmptyRunState(targetConfig));
      setConnectionStatus("awaiting_run");
      setConnectionError(null);
      setLastSyncedAt(new Date().toISOString());
      setHasLiveData(false);
      return true;
    }

    setConnectionStatus("unreachable");
    setConnectionError(result.error);
    return false;
  }, []);

  useEffect(() => {
    const stored = loadPersistedRunnerConfig();
    const initial = stored ?? DEFAULT_RUNNER_CONFIG;
    setConfig(initial);
    if (stored) {
      setRunState(createEmptyRunState(stored));
    }
    void pollEndpoint(initial);
  }, [pollEndpoint]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void pollEndpoint(config);
    }, config.pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [config, pollEndpoint]);

  const saveConfig = useCallback(
    (nextConfig: RunnerConfig) => {
      setConfig(nextConfig);
      persistRunnerConfig(nextConfig);
      void pollEndpoint(nextConfig);
    },
    [pollEndpoint],
  );

  const refreshNow = useCallback(async () => {
    return pollEndpoint(config);
  }, [config, pollEndpoint]);

  return (
    <MissionContext.Provider
      value={{
        config,
        runState,
        connectionStatus,
        connectionError,
        lastSyncedAt,
        hasLiveData,
        saveConfig,
        refreshNow,
      }}
    >
      {children}
    </MissionContext.Provider>
  );
}
