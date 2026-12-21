import { createContext, useContext } from "react";

import type { RunState, RunnerConfig, RunnerConnectionStatus } from "@/lib/types";

export interface MissionContextValue {
  config: RunnerConfig;
  runState: RunState;
  connectionStatus: RunnerConnectionStatus;
  connectionError: string | null;
  lastSyncedAt: string | null;
  hasLiveData: boolean;
  saveConfig: (nextConfig: RunnerConfig) => void;
  refreshNow: () => Promise<boolean>;
}

export const MissionContext = createContext<MissionContextValue | null>(null);

export function useMission(): MissionContextValue {
  const ctx = useContext(MissionContext);
  if (!ctx) {
    throw new Error("useMission must be used inside MissionProvider");
  }
  return ctx;
}
