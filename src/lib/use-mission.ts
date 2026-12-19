import { createContext, useContext } from "react";

import type { CloudConfig, RunState } from "@/lib/types";

export interface MissionContextValue {
  config: CloudConfig;
  runState: RunState;
  hydrated: boolean;
  liveReachable: boolean | null;
  lastLiveSyncAt: string | null;
  startOrToggle: () => void;
  stepOnce: () => void;
  pullThePlug: () => void;
  resume: () => void;
  reset: () => void;
  saveConfig: (nextConfig: CloudConfig) => void;
  probeLiveRunner: () => Promise<boolean>;
}

export const MissionContext = createContext<MissionContextValue | null>(null);

export function useMission(): MissionContextValue {
  const ctx = useContext(MissionContext);
  if (!ctx) {
    throw new Error("useMission must be used inside MissionProvider");
  }
  return ctx;
}
