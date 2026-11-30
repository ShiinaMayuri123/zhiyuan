import { execFile } from "node:child_process";
import { mkdir, rm, copyFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Env } from "./env";

const exec = promisify(execFile);

export function offsiteTargets(env: Pick<Env, "BACKUP_RCLONE_REMOTE" | "BACKUP_GIT_REMOTE">): {
  rclone: string;
  git: string;
} {
  return {
    rclone: env.BACKUP_RCLONE_REMOTE.trim(),
    git: env.BACKUP_GIT_REMOTE.trim(),
  };
}

export function shouldSkipOffsite(targets: { rclone: string; git: string }): boolean {
  return targets.rclone.trim() === "" && targets.git.trim() === "";
}

async function syncGit(archive: string, remote: string, branch: string): Promise<void> {
  const dir = path.resolve("data/offsite-git");
  const name = path.basename(archive);
  await mkdir(path.dirname(dir), { recursive: true });
  try {
    await exec("git", ["clone", "--branch", branch, "--single-branch", remote, dir]);
  } catch {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    await exec("git", ["init", "-b", branch, dir]);
    await exec("git", ["-C", dir, "remote", "add", "origin", remote]);
  }
  await copyFile(archive, path.join(dir, name));
  await exec("git", ["-C", dir, "add", name]);
  await exec("git", [
    "-C",
    dir,
    "-c",
    "user.email=backup@localhost",
    "-c",
    "user.name=知园备份",
    "commit",
    "-m",
    `backup: ${name}`,
  ]);
  await exec("git", ["-C", dir, "push", "--set-upstream", "origin", branch]);
}

export async function syncOffsite(
  archive: string,
  env: Pick<Env, "BACKUP_RCLONE_REMOTE" | "BACKUP_GIT_REMOTE" | "BACKUP_GIT_BRANCH">,
): Promise<{ skipped: boolean; actions: string[] }> {
  const targets = offsiteTargets(env);
  if (shouldSkipOffsite(targets)) return { skipped: true, actions: [] };
  const actions: string[] = [];
  if (targets.rclone) {
    await exec("rclone", ["copy", archive, targets.rclone, "--retries", "2"]);
    actions.push("rclone");
  }
  if (targets.git) {
    await syncGit(archive, targets.git, env.BACKUP_GIT_BRANCH.trim() || "main");
    actions.push("git");
  }
  return { skipped: false, actions };
}
