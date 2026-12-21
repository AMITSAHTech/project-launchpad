import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("statusServer serves 204 empty, 200 live RunState, rejects POST (405), and enforces CORS allowlist", async () => {
  const tmpRuns = await fs.mkdtemp(path.join(os.tmpdir(), "nc-srv-"));
  const port = 8799;
  const child = spawn(process.execPath, ["--import", "tsx", "src/statusServer.ts"], {
    cwd: path.resolve(process.cwd()),
    env: { ...process.env, RUNS_DIR: tmpRuns, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("statusServer failed to start in time")), 5000);
      child.stdout.on("data", (chunk) => {
        if (String(chunk).includes("Listening on")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.stderr.on("data", (chunk) => {
        clearTimeout(timer);
        reject(new Error(`statusServer stderr: ${String(chunk)}`));
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error(`statusServer exited early with code ${code}`));
      });
    });

    const health = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");

    const emptyState = await fetch(`http://127.0.0.1:${port}/run-state`);
    assert.equal(emptyState.status, 204);

    const postRes = await fetch(`http://127.0.0.1:${port}/health`, { method: "POST" });
    assert.equal(postRes.status, 405);

    await fs.writeFile(
      path.join(tmpRuns, "run-state.json"),
      JSON.stringify({ runId: "run-live-test", status: "running" }),
      "utf8",
    );

    const allowed = await fetch(`http://127.0.0.1:${port}/run-state`, {
      headers: { Origin: "http://127.0.0.1:4173" },
    });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get("access-control-allow-origin"), "http://127.0.0.1:4173");
    const parsed = (await allowed.json()) as { runId: string };
    assert.equal(parsed.runId, "run-live-test");

    const blocked = await fetch(`http://127.0.0.1:${port}/run-state`, {
      headers: { Origin: "https://untrusted.example" },
    });
    assert.equal(blocked.headers.get("access-control-allow-origin"), null);
  } finally {
    child.kill();
    await fs.rm(tmpRuns, { recursive: true, force: true });
  }
});
