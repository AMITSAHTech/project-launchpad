import { promises as fs } from "node:fs";
import path from "node:path";
import type { AgentRole, DashboardLogEntry, LogSeverity } from "../types.js";

export interface AuditLogEntry {
  timestamp: string;
  runId: string;
  taskId?: string;
  agent: string;
  severity: LogSeverity;
  action: string;
  result: string;
  verification?: string;
  recoveryEvent?: string;
  humanIntervention: "none" | string;
}

const SECRET_PATTERNS: RegExp[] = [
  /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bsq[upa]_[A-Za-z0-9]{16,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
  /\bBasic\s+[A-Za-z0-9+/=]{8,}/gi,
  /(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi,
  /\b(SONAR_TOKEN|SONARQUBE_TOKEN|GITHUB_TOKEN|ANTHROPIC_API_KEY|OPENAI_API_KEY|STATUS_SERVER_TOKEN)=[^\s"']+/gi,
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match) =>
      match.includes("://") && match.includes("@") ? "$1[REDACTED]@" : "[REDACTED]",
    );
  }
  return out;
}

function toAgentRole(agentName: string): AgentRole {
  const lower = agentName.toLowerCase();
  if (lower.includes("scout")) return "Scout";
  if (lower.includes("plan")) return "Planner";
  if (lower.includes("tirion") || lower.includes("work")) return "Tirion";
  if (lower.includes("verif")) return "Verifier";
  if (lower.includes("report")) return "Reporter";
  return "Orchestrator";
}

export class NightShiftLogger {
  constructor(private readonly logPath: string) {}

  async append(entry: Omit<AuditLogEntry, "timestamp">): Promise<DashboardLogEntry> {
    const timestamp = new Date().toISOString();
    const safeEntry: AuditLogEntry = {
      timestamp,
      runId: entry.runId,
      ...(entry.taskId ? { taskId: entry.taskId } : {}),
      agent: entry.agent,
      severity: entry.severity,
      action: entry.action,
      result: redactSecrets(entry.result),
      ...(entry.verification ? { verification: redactSecrets(entry.verification) } : {}),
      ...(entry.recoveryEvent ? { recoveryEvent: redactSecrets(entry.recoveryEvent) } : {}),
      humanIntervention: entry.humanIntervention,
    };

    await fs.mkdir(path.dirname(this.logPath), { recursive: true });
    await fs.appendFile(this.logPath, JSON.stringify(safeEntry) + "\n", "utf8");
    console.log(`[${safeEntry.timestamp}] ${safeEntry.severity} ${safeEntry.agent}/${safeEntry.action}: ${safeEntry.result}`);

    return {
      id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: safeEntry.timestamp,
      runId: safeEntry.runId,
      taskId: safeEntry.taskId ?? "system",
      agent: toAgentRole(safeEntry.agent),
      severity: safeEntry.severity,
      message: `${safeEntry.action}: ${safeEntry.result}`,
      ...(safeEntry.verification ? { metadata: safeEntry.verification } : {}),
    };
  }
}
