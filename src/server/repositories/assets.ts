import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { STORED_NAME } from "@/lib/uploads";
import type { Viewer } from "../auth/viewer";
import { isOwner } from "../auth/viewer";
import { getEnv } from "../env";
import { getDb } from "../db";
import { assets } from "../db/schema";
import { AppError } from "../errors";
import { randomStoredName, readImageFile } from "../images";

export type AssetRecord = {
  id: string;
  storedName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  noteId: string | null;
};

function mapAsset(row: typeof assets.$inferSelect): AssetRecord {
  return {
    id: row.id,
    storedName: row.storedName,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    noteId: row.noteId,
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
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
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
  return mapAsset(row);
}

export async function getAssetByStoredName(viewer: Viewer, storedName: string): Promise<AssetRecord | null> {
  if (viewer.role !== "visitor" && viewer.role !== "owner") throw new AppError(401, "请先登录");
  if (!STORED_NAME.test(storedName)) return null;
  const rows = await getDb().select().from(assets).where(eq(assets.storedName, storedName)).limit(1);
  const row = rows[0];
  return row ? mapAsset(row) : null;
}

export async function listAllAssets(viewer: Viewer): Promise<AssetRecord[]> {
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
  const rows = await getDb().select().from(assets);
  return rows.map(mapAsset);
}

export async function attachAssetsInContent(viewer: Viewer, noteId: string, content: string): Promise<void> {
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
  const names = new Set<string>();
  const pattern = /\/assets\/([a-f0-9]{32}\.(?:jpg|png|gif|webp))/g;
  for (const match of content.matchAll(pattern)) {
    const name = match[1];
    if (name) names.add(name);
  }
  if (names.size === 0) return;
  await getDb().update(assets).set({ noteId }).where(inArray(assets.storedName, [...names]));
}
