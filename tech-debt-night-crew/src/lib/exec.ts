import { execFile } from "node:child_process";

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const WIN_CMD_SHIMS = new Set([
  "npm",
  "npx",
  "pnpm",
  "yarn",
  "omega",
  "sonar-scanner",
  "sonar-scanner-npm",
]);
const UNSAFE_WIN_CMD_CHARS = /[&|^%<>\r\n"]/;

const SAFE_TEST_ENV_KEYS = [
  "PATH",
  "Path",
  "HOME",
  "USERPROFILE",
  "HOMEDRIVE",
  "HOMEPATH",
  "TEMP",
  "TMP",
  "TMPDIR",
  "SystemRoot",
  "ComSpec",
  "PATHEXT",
  "APPDATA",
  "LOCALAPPDATA",
  "NODE_ENV",
  "CI",
];

export function buildSanitizedChildEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {};
  for (const key of SAFE_TEST_ENV_KEYS) {
    const val = process.env[key];
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return { ...clean, ...extra };
}

export function resolveExecutable(command: string): string {
  if (process.platform === "win32" && WIN_CMD_SHIMS.has(command.toLowerCase())) {
    return `${command}.cmd`;
  }
  return command;
}

export function assertSafeCommandArgs(args: string[]): void {
  for (const arg of args) {
    if (UNSAFE_WIN_CMD_CHARS.test(arg)) {
      throw new Error("Refusing unsafe shell metacharacters in command argument.");
    }
  }
}

export function runCommand(
  command: string,
  args: string[],
  options: {
    cwd?: string;
    timeoutMs?: number;
    env?: NodeJS.ProcessEnv;
    maxBufferBytes?: number;
  } = {},
): Promise<ExecResult> {
  const executable = resolveExecutable(command);
  const needsShell = process.platform === "win32" && executable.toLowerCase().endsWith(".cmd");

  if (needsShell) {
    assertSafeCommandArgs(args);
  }

  return new Promise((resolve) => {
    execFile(
      executable,
      args,
      {
        cwd: options.cwd,
        timeout: options.timeoutMs ?? 120_000,
        env: options.env ?? process.env,
        maxBuffer: options.maxBufferBytes ?? 4 * 1024 * 1024,
        shell: needsShell,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({
            stdout: String(stdout ?? ""),
            stderr: String(stderr ?? ""),
            exitCode: 0,
          });
          return;
        }
        const errCode = (error as { code?: number | string }).code;
        resolve({
          stdout: String(stdout ?? ""),
          stderr: String(stderr ?? error.message),
          exitCode: typeof errCode === "number" ? errCode : 1,
        });
      },
    );
  });
}
