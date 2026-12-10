import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { STORED_NAME } from "@/lib/uploads";
import type { Viewer } from "../auth/viewer";
import { assertPublicReader, isOwner, requireOwner } from "../auth/viewer";
import { getEnv } from "../env";
import { getDb } from "../db";
import { assets, notes } from "../db/schema";
import { AppError } from "../errors";
import { randomStoredName, readImageFile } from "../images";

export type AssetRecord = {
  id: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  noteId: string | null;
  /** True when the linked note is published; false for drafts or unattached uploads. */
  publiclyReadable: boolean;
};

function mapAsset(row: typeof assets.$inferSelect, publiclyReadable: boolean): AssetRecord {
  return {
    id: row.id,
    storedName: row.storedName,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    noteId: row.noteId,
    publiclyReadable,
  };
}

export function uploadRoot(): string {
  return path.resolve(getEnv().UPLOAD_DIR);
}

export function assetPath(storedName: string): string {
  if (!STORED_NAME.test(storedName)) throw new AppError(404, "没有找到");
  const root = uploadRoot();
  const full = path.resolve(root, storedName);
  if (!full.startsWith(`${root}${path.sep}`)) throw new AppError(404, "没有找到");
  return full;
}

export async function saveAsset(viewer: Viewer, file: File, noteId: string | null): Promise<AssetRecord> {
  requireOwner(viewer);
  const { buffer, image } = await readImageFile(file);
  const storedName = randomStoredName(image.ext);
  const root = uploadRoot();
  await mkdir(root, { recursive: true });
  await writeFile(assetPath(storedName), buffer);
  const original = file.name.trim().slice(0, 180) || `image.${image.ext}`;
  const rows = await getDb()
    .insert(assets)
    .values({
      storedName,
      originalName: original,
      mimeType: image.mime,
      sizeBytes: buffer.length,
      noteId,
    })
    .returning();
  const row = rows[0];
  if (!row) throw new AppError(500, "服务器出错了");
  return mapAsset(row, false);
}

export async function getAssetByStoredName(viewer: Viewer, storedName: string): Promise<AssetRecord | null> {
  assertPublicReader(viewer);
  if (!STORED_NAME.test(storedName)) return null;
  const rows = await getDb()
    .select({
      asset: assets,
      noteStatus: notes.status,
    })
    .from(assets)
    .leftJoin(notes, eq(assets.noteId, notes.id))
    .where(eq(assets.storedName, storedName))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const publiclyReadable = row.asset.noteId !== null && row.noteStatus === "published";
  if (publiclyReadable) return mapAsset(row.asset, true);
  if (isOwner(viewer)) return mapAsset(row.asset, false);
  return null;
}

export async function listAllAssets(viewer: Viewer): Promise<AssetRecord[]> {
  requireOwner(viewer);
  const rows = await getDb()
    .select({ asset: assets, noteStatus: notes.status })
    .from(assets)
    .leftJoin(notes, eq(assets.noteId, notes.id));
  return rows.map((row) =>
    mapAsset(row.asset, row.asset.noteId !== null && row.noteStatus === "published"),
  );
}

export async function attachAssetsInContent(viewer: Viewer, noteId: string, content: string): Promise<void> {
  requireOwner(viewer);
  const names = new Set<string>();
  const pattern = /\/assets\/([a-f0-9]{32}\.(?:jpg|png|gif|webp))/g;
  for (const match of content.matchAll(pattern)) {
    const name = match[1];
    if (name) names.add(name);
  }
  const listed = [...names];
  await getDb().transaction(async (tx) => {
    if (listed.length > 0) {
      await tx
        .update(assets)
        .set({ noteId })
        .where(and(inArray(assets.storedName, listed), or(isNull(assets.noteId), eq(assets.noteId, noteId))));
      await tx
        .update(assets)
        .set({ noteId: null })
        .where(and(eq(assets.noteId, noteId), notInArray(assets.storedName, listed)));
    } else {
      await tx.update(assets).set({ noteId: null }).where(eq(assets.noteId, noteId));
    }
  });
}

/** Detach/remove files that belong to a note being deleted. */
export async function deleteAssetsForNote(viewer: Viewer, noteId: string): Promise<void> {
  requireOwner(viewer);
  const rows = await getDb().select().from(assets).where(eq(assets.noteId, noteId));
  if (rows.length === 0) return;
  await getDb().delete(assets).where(eq(assets.noteId, noteId));
  await Promise.all(
    rows.map(async (row) => {
      try {
        await unlink(assetPath(row.storedName));
      } catch {
        /* file may already be gone */
      }
    }),
  );
}
