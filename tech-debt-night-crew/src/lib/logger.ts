import { promises as fs } from "node:fs";
import path from "node:path";

// FR-11: append-only, ISO-8601 timestamped log. Never edited or
// reconstructed after the fact - this file only ever appends (SRS
// section 7.1's schema).
export interface LogEntry {
  timestamp: string;
  runId: string;
  taskId?: string;
  agent: string;
  action: string;
  result: string;
  verification?: string;
  recoveryEvent?: string;
  humanIntervention: "none" | string;
}

export class NightShiftLogger {
  constructor(private readonly logPath: string) {}

  async append(entry: Omit<LogEntry, "timestamp">): Promise<void> {
    const line: LogEntry = { timestamp: new Date().toISOString(), ...entry };
    await fs.mkdir(path.dirname(this.logPath), { recursive: true });
    await fs.appendFile(this.logPath, JSON.stringify(line) + "\n", "utf8");
    // Echo a short human-readable line to stdout too, for live monitoring
    // during the long run.
    console.log(`[${line.timestamp}] ${line.agent}/${line.action}: ${line.result}`);
  }
}
