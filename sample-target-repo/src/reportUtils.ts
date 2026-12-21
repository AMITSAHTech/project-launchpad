// Seeded issue 4: unused import - a classic "remove this unused import"
// code smell (the TypeScript compiler itself would flag this one too).
import { randomUUID } from "node:crypto";

// Seeded issue 5: a Promise created but never awaited and with no error
// handling - a classic "this Promise should be awaited" bug-level
// finding. A crash inside simulateSlowWrite is silently swallowed here.
export async function writeReportLine(lines: string[], line: string): Promise<void> {
  lines.push(line);
  await simulateSlowWrite(line);
}

async function simulateSlowWrite(_line: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 1));
}

export function summarize(lines: string[]): string {
  return `${lines.length} line(s) recorded`;
}
