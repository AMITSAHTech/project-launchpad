import { timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkerConfig } from "./lib/config.js";

const config = loadWorkerConfig();
const runStatePath = path.resolve(config.runsDir, "run-state.json");
const logPath = path.resolve(config.runsDir, "night-shift.log");
const reportPath = path.resolve(config.runsDir, "morning-report.md");
const bindHost = process.env.HOST ?? "127.0.0.1";
const statusToken = process.env.STATUS_SERVER_TOKEN ?? "";

function isAuthorized(req: http.IncomingMessage): boolean {
  if (!statusToken) {
    return true;
  }
  const header = req.headers.authorization ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const provided = Buffer.from(header.slice(7), "utf8");
  const expected = Buffer.from(statusToken, "utf8");
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

function applySecurityAndCorsHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): boolean {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");

  const requestOrigin = req.headers.origin;
  const allowedOrigin = requestOrigin
    ? config.allowedOrigins.find((entry) => entry === requestOrigin)
    : undefined;
  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return true;
  }

  return false;
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export function createStatusServer(): http.Server {
  return http.createServer(async (req, res) => {
    try {
      if (applySecurityAndCorsHeaders(req, res)) return;

      if (req.method !== "GET") {
        res.writeHead(405, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Method not allowed. Status server is read-only." }));
        return;
      }

      const url = new URL(req.url ?? "/", "http://localhost");

      if (url.pathname === "/health") {
        const raw = await readTextIfExists(runStatePath);
        let runId: string | null = null;
        let status = "idle";
        let heartbeatAt: string | null = null;
        if (raw) {
          const parsed = JSON.parse(raw) as { runId?: string; status?: string; heartbeatAt?: string };
          runId = parsed.runId ?? null;
          status = parsed.status ?? "idle";
          heartbeatAt = parsed.heartbeatAt ?? null;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, runId, status, heartbeatAt, service: "tech-debt-night-crew" }));
        return;
      }

      if (!isAuthorized(req)) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }

      if (url.pathname === "/run-state") {
        const raw = await readTextIfExists(runStatePath);
        if (!raw) {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(raw);
        return;
      }

      if (url.pathname === "/logs") {
        const raw = await readTextIfExists(logPath);
        const lines = raw
          ? raw
              .split(/\r?\n/)
              .filter(Boolean)
              .slice(-200)
          : [];
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ lines }));
        return;
      }

      if (url.pathname === "/report") {
        const raw = await readTextIfExists(reportPath);
        if (!raw) {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "No morning report generated yet." }));
          return;
        }
        res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
        res.end(raw);
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
    } catch (err) {
      console.error("[status-server] Request error:", err);
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Internal server error" }));
    }
  });
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const isLoopback = bindHost === "127.0.0.1" || bindHost === "localhost" || bindHost === "::1";
  if (!isLoopback && !statusToken) {
    console.error("[status-server] Refusing non-loopback bind without STATUS_SERVER_TOKEN.");
    process.exit(1);
  }
  const server = createStatusServer();
  server.listen(config.statusServerPort, bindHost, () => {
    console.log(
      `[status-server] Listening on http://${bindHost}:${config.statusServerPort} (serving ${runStatePath})`,
    );
  });
}
