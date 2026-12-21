import { promises as fs } from "node:fs";
import path from "node:path";
import { runCommand } from "./exec.js";
import { redactSecrets } from "./logger.js";

const VALID_BRANCH_RE = /^[a-zA-Z0-9._/-]+$/;
const FORBIDDEN_STAGE_PATTERNS = [
  /(^|\/)\.env($|\.)/i,
  /\.pem$/i,
  /\.key$/i,
  /^runs\//i,
  /^\.github\/workflows\//i,
  /node_modules\//i,
];

export function assertValidBranchName(branch: string): string {
  const cleaned = branch.trim();
  if (
    !cleaned ||
    cleaned.startsWith("-") ||
    cleaned.includes("..") ||
    !VALID_BRANCH_RE.test(cleaned)
  ) {
    throw new Error(`Invalid or unsafe git branch name: "${branch}"`);
  }
  return cleaned;
}

function sanitizeBranchSegment(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9._/-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/\.\.+/g, "-")
    .replace(/^-+/, "");
  return assertValidBranchName(cleaned);
}

function assertNotBaseBranch(branch: string, baseBranch: string): void {
  const normalized = branch.toLowerCase();
  if (normalized === baseBranch.toLowerCase() || normalized === "main" || normalized === "master") {
    throw new Error(`Safety violation: refusing to write directly to protected branch "${branch}".`);
  }
}

export async function isGitRepository(repoDir: string): Promise<boolean> {
  const res = await runCommand("git", ["rev-parse", "--is-inside-work-tree"], { cwd: repoDir });
  return res.exitCode === 0 && res.stdout.trim() === "true";
}

export async function ensureTaskWorktree(
  repoDir: string,
  worktreesRoot: string,
  taskId: string,
  branchRaw: string,
  baseBranch: string,
): Promise<string> {
  const branch = sanitizeBranchSegment(branchRaw);
  assertNotBaseBranch(branch, baseBranch);

  const safeDirName = taskId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const worktreeDir = path.resolve(worktreesRoot, safeDirName);
  const resolvedRoot = path.resolve(worktreesRoot);
  if (!worktreeDir.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Refusing worktree path outside worktrees root: ${worktreeDir}`);
  }

  await fs.mkdir(resolvedRoot, { recursive: true });

  const exists = await fs
    .stat(path.join(worktreeDir, ".git"))
    .then(() => true)
    .catch(() => false);
  if (exists) {
    return worktreeDir;
  }

  const branchExists =
    (
      await runCommand("git", ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], {
        cwd: repoDir,
      })
    ).exitCode === 0;

  const args = branchExists
    ? ["worktree", "add", worktreeDir, branch]
    : ["worktree", "add", "-b", branch, worktreeDir, baseBranch];

  const added = await runCommand("git", args, { cwd: repoDir });
  if (added.exitCode !== 0) {
    throw new Error(
      `Failed to create isolated worktree for ${branch}: ${redactSecrets(added.stderr.trim() || added.stdout.trim())}`,
    );
  }

  return worktreeDir;
}

export async function listChangedFiles(worktreeDir: string): Promise<string[]> {
  const status = await runCommand("git", ["status", "--porcelain"], { cwd: worktreeDir });
  return status.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length >= 4)
    .map((line) => line.slice(3).trim().replace(/^"|"$/g, "").replace(/\\/g, "/"))
    .filter(Boolean);
}

/**
 * Checks that Tirion only modified the target source file or a matching test file.
 * Blocks prompt-injection drift into unrelated files, secrets, or CI workflows.
 */
export function isPathInTaskScope(changedPath: string, targetFile: string): boolean {
  const normalizedChanged = changedPath.replace(/\\/g, "/").replace(/^\.\//, "");
  const normalizedTarget = targetFile.replace(/\\/g, "/").replace(/^\.\//, "");

  if (FORBIDDEN_STAGE_PATTERNS.some((re) => re.test(normalizedChanged))) {
    return false;
  }
  if (normalizedChanged === normalizedTarget) {
    return true;
  }

  const baseName = path.posix.basename(normalizedTarget).replace(/\.[^.]+$/, "");
  const changedBase = path.posix.basename(normalizedChanged);
  const isMatchingTest =
    (changedBase.startsWith(`${baseName}.test.`) || changedBase.startsWith(`${baseName}.spec.`)) &&
    /(^|\/)(test|tests|__tests__)\/|(\.test\.|\.spec\.)/i.test(normalizedChanged);

  return isMatchingTest;
}

export async function getWorktreeDiff(
  worktreeDir: string,
  baseBranch = "main",
  maxLines = 120,
): Promise<{
  filesChanged: number;
  changedFiles: string[];
  diffSummary: string;
  diffLines: string[];
}> {
  let changedFiles = await listChangedFiles(worktreeDir);
  let stat = await runCommand("git", ["diff", "--stat"], { cwd: worktreeDir });
  let diff = await runCommand("git", ["diff", "--unified=3"], { cwd: worktreeDir });

  // If the coding agent already committed its change on the isolated branch, inspect baseBranch...HEAD.
  if (changedFiles.length === 0) {
    const committedNames = await runCommand("git", ["diff", "--name-only", `${baseBranch}...HEAD`], {
      cwd: worktreeDir,
    });
    changedFiles = committedNames.stdout
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\\/g, "/"))
      .filter(Boolean);
    if (changedFiles.length > 0) {
      stat = await runCommand("git", ["diff", "--stat", `${baseBranch}...HEAD`], {
        cwd: worktreeDir,
      });
      diff = await runCommand("git", ["diff", "--unified=3", `${baseBranch}...HEAD`], {
        cwd: worktreeDir,
      });
    }
  }

  if (changedFiles.length === 0) {
    return {
      filesChanged: 0,
      changedFiles: [],
      diffSummary: "No file modifications produced.",
      diffLines: [],
    };
  }

  const rawLines = redactSecrets(diff.stdout)
    .split(/\r?\n/)
    .filter((line) => line.length > 0);

  return {
    filesChanged: changedFiles.length,
    changedFiles,
    diffSummary:
      redactSecrets(stat.stdout.trim().replace(/\s+/g, " ")) ||
      `${changedFiles.length} file(s) modified`,
    diffLines: rawLines.slice(0, maxLines),
  };
}

export async function commitAndPushBranch(
  worktreeDir: string,
  branch: string,
  baseBranch: string,
  commitMessage: string,
  targetFile?: string,
): Promise<{ committed: boolean; pushed: boolean; error?: string }> {
  const safeBranch = assertValidBranchName(branch);
  assertNotBaseBranch(safeBranch, baseBranch);

  const changedFiles = await listChangedFiles(worktreeDir);
  if (changedFiles.length === 0) {
    // Support already-committed isolated branches (e.g., if the coding agent committed directly).
    const committedNames = await runCommand("git", ["diff", "--name-only", `${baseBranch}...HEAD`], {
      cwd: worktreeDir,
    });
    const committedFiles = committedNames.stdout
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/\\/g, "/"))
      .filter(Boolean);
    if (committedFiles.length === 0) {
      return { committed: false, pushed: false };
    }
    const forbiddenCommitted = committedFiles.filter((file) =>
      FORBIDDEN_STAGE_PATTERNS.some((re) => re.test(file)),
    );
    if (forbiddenCommitted.length > 0) {
      return {
        committed: false,
        pushed: false,
        error: `Blocked pushing forbidden files: ${forbiddenCommitted.join(", ")}`,
      };
    }
    if (targetFile) {
      const outOfScopeCommitted = committedFiles.filter(
        (file) => !isPathInTaskScope(file, targetFile),
      );
      if (outOfScopeCommitted.length > 0) {
        return {
          committed: false,
          pushed: false,
          error: `Blocked out-of-scope committed edits: ${outOfScopeCommitted.join(", ")}`,
        };
      }
    }
    const pushExisting = await runCommand("git", ["push", "-u", "origin", safeBranch], {
      cwd: worktreeDir,
    });
    if (pushExisting.exitCode !== 0) {
      return {
        committed: true,
        pushed: false,
        error: `git push failed: ${redactSecrets(pushExisting.stderr.trim())}`,
      };
    }
    return { committed: true, pushed: true };
  }

  const forbidden = changedFiles.filter((file) =>
    FORBIDDEN_STAGE_PATTERNS.some((re) => re.test(file)),
  );
  if (forbidden.length > 0) {
    return {
      committed: false,
      pushed: false,
      error: `Blocked staging forbidden files: ${forbidden.join(", ")}`,
    };
  }

  if (targetFile) {
    const outOfScope = changedFiles.filter((file) => !isPathInTaskScope(file, targetFile));
    if (outOfScope.length > 0) {
      return {
        committed: false,
        pushed: false,
        error: `Blocked out-of-scope edits (expected ${targetFile} or its test): ${outOfScope.join(", ")}`,
      };
    }
  }

  const add = await runCommand("git", ["add", "--", ...changedFiles], { cwd: worktreeDir });
  if (add.exitCode !== 0) {
    return {
      committed: false,
      pushed: false,
      error: `git add failed: ${redactSecrets(add.stderr.trim())}`,
    };
  }

  const commit = await runCommand("git", ["commit", "-m", commitMessage], { cwd: worktreeDir });
  if (commit.exitCode !== 0) {
    return {
      committed: false,
      pushed: false,
      error: `git commit failed: ${redactSecrets(commit.stderr.trim())}`,
    };
  }

  const hasOrigin =
    (await runCommand("git", ["remote", "get-url", "origin"], { cwd: worktreeDir })).exitCode === 0;
  if (!hasOrigin) {
    return { committed: true, pushed: false, error: "No git remote named 'origin' configured." };
  }

  const push = await runCommand("git", ["push", "-u", "origin", safeBranch], { cwd: worktreeDir });
  if (push.exitCode !== 0) {
    return {
      committed: true,
      pushed: false,
      error: `git push failed: ${redactSecrets(push.stderr.trim())}`,
    };
  }

  return { committed: true, pushed: true };
}
