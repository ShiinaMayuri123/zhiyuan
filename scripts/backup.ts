import { execFile } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { yamlString } from "../src/lib/format";
import { closeDb } from "../src/server/db";
import { getEnv } from "../src/server/env";
import { syncOffsite } from "../src/server/offsite";
import { listAllAssets, uploadRoot } from "../src/server/repositories/assets";
import { listAllNotes } from "../src/server/repositories/notes";
import { findUserByEmail } from "../src/server/repositories/users";

const exec = promisify(execFile);

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function main(): Promise<void> {
  const env = getEnv();
  const owner = await findUserByEmail(env.OWNER_EMAIL);
  if (!owner) {
    throw new Error("backup failed: owner is not seeded");
  }
  const viewer = { role: "owner" as const, userId: owner.id, name: owner.name, email: owner.email };
  const id = stamp();
  const root = path.resolve(env.BACKUP_DIR);
  const folder = `kb-${id}`;
  const work = path.join(root, folder);
  await mkdir(path.join(work, "notes"), { recursive: true });
  await mkdir(path.join(work, "uploads"), { recursive: true });
  await exec("pg_dump", [
    "--format=custom",
    "--no-owner",
    "--file",
    path.join(work, "database.dump"),
    "--dbname",
    env.DATABASE_URL,
  ]);
  const notes = await listAllNotes(viewer);
  for (const note of notes) {
    const body = [
      "---",
      `title: ${yamlString(note.title)}`,
      `slug: ${yamlString(note.slug)}`,
      `status: ${note.status}`,
      `domain: ${note.domainSlug ? yamlString(note.domainSlug) : "null"}`,
      `publishedAt: ${note.publishedAt ? yamlString(note.publishedAt.toISOString()) : "null"}`,
      `updatedAt: ${yamlString(note.updatedAt.toISOString())}`,
      "---",
      "",
      note.content,
      "",
    ].join("\n");
    await writeFile(path.join(work, "notes", `${note.slug}.md`), body, "utf8");
  }
  const assets = await listAllAssets(viewer);
  for (const asset of assets) {
    await copyFile(path.join(uploadRoot(), asset.storedName), path.join(work, "uploads", asset.storedName));
  }
  const manifest = {
    format: "kb-backup-v1",
    createdAt: new Date().toISOString(),
    noteCount: notes.length,
    assetCount: assets.length,
    includesDrafts: true,
  };
  await writeFile(path.join(work, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  const archive = path.join(root, `${folder}.tar.gz`);
  await exec("tar", ["-czf", archive, "-C", root, folder]);
  console.log(`backup package: ${archive}`);
  const synced = await syncOffsite(archive, env);
  if (synced.skipped) console.log("offsite sync skipped: no remote configured");
  else console.log(`offsite sync completed: ${synced.actions.join(", ")}`);
  await closeDb();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
