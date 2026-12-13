import { execFile } from "node:child_process";
import { access, cp, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getEnv } from "../src/server/env";

const exec = promisify(execFile);

async function main(): Promise<void> {
  const archive = process.argv[2];
  if (!archive) {
    console.error("用法: npm run restore -- /path/to/kb-<时间>.tar.gz");
    process.exit(2);
  }
  await access(archive);
  const env = getEnv();
  const tmp = await mkdtemp(path.join(os.tmpdir(), "zhiyuan-restore-"));
  try {
    await exec("tar", ["-xzf", archive, "-C", tmp]);
    const entries = await exec("tar", ["-tzf", archive]);
    const top = entries.stdout
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0)
      ?.split("/")[0];
    if (!top) throw new Error("备份包为空");
    const work = path.join(tmp, top);
    const dump = path.join(work, "database.dump");
    const uploads = path.join(work, "uploads");
    await access(dump);
    console.log(`restoring database from ${dump}`);
    await exec("pg_restore", [
      "--clean",
      "--if-exists",
      "--no-owner",
      "--dbname",
      env.DATABASE_URL,
      dump,
    ]);
    try {
      await access(uploads);
      await cp(uploads, path.resolve(env.UPLOAD_DIR), { recursive: true, force: true });
      console.log(`restored uploads into ${path.resolve(env.UPLOAD_DIR)}`);
    } catch {
      console.log("backup has no uploads directory; skipped");
    }
    console.log("restore completed");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
