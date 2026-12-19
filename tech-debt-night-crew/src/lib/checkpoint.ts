import { promises as fs } from "node:fs";
import path from "node:path";
import type { RunState } from "../types.js";

// FR-7: durable checkpointing. Atomic write (temp file + rename) so a
// crash mid-write never corrupts the previous good checkpoint, and a
// fresh process can always reload a consistent state (SRS section 7.3).
export class CheckpointStore {
  constructor(private readonly filePath: string) {}

  async load(): Promise<RunState | null> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      return JSON.parse(raw) as RunState;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  async save(state: RunState): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
    await fs.rename(tmp, this.filePath); // atomic on the same filesystem
  }
}
