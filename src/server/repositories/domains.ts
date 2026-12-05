import "server-only";
import { eq } from "drizzle-orm";
import { domainColor, normalizeHex } from "@/lib/domain-color";
import type { DirectoryDomain } from "@/lib/directory";
import { suggestSlug } from "@/lib/slug";
import type { Viewer } from "../auth/viewer";
import { assertPublicReader, requireOwner } from "../auth/viewer";
import { getDb } from "../db";
import { domains } from "../db/schema";
import { AppError, isUniqueViolation } from "../errors";
import type { DomainWrite } from "../validation";

function mapDomain(row: typeof domains.$inferSelect): DirectoryDomain {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    colorHex: normalizeHex(row.colorHex),
  };
}

function assertOwner(viewer: Viewer): void {
  requireOwner(viewer);
}

async function loadAll(): Promise<DirectoryDomain[]> {
  const rows = await getDb().select().from(domains);
  return rows.map(mapDomain);
}

async function assertParent(parentId: string | null, domainId: string | null): Promise<void> {
  if (!parentId) return;
  if (domainId && parentId === domainId) throw new AppError(400, "领域不能以自己为父级");
  const all = await loadAll();
  const byId = new Map(all.map((domain) => [domain.id, domain]));
  if (!byId.has(parentId)) throw new AppError(400, "父领域不存在");
  const seen = new Set<string>();
  let current: string | null = parentId;
  while (current) {
    if (domainId && current === domainId) throw new AppError(400, "不能把领域移动到自己的子级下");
    if (seen.has(current)) throw new AppError(400, "领域层级出现循环");
    seen.add(current);
    current = byId.get(current)?.parentId ?? null;
  }
}

async function uniqueSlug(name: string): Promise<string> {
  const base = suggestSlug(name) || "domain";
  const existing = new Set((await loadAll()).map((domain) => domain.slug));
  if (!existing.has(base)) return base;
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${base}-${index}`.slice(0, 80);
    if (!existing.has(candidate)) return candidate;
  }
  throw new AppError(409, "无法生成不重复的领域链接");
}

export async function listDomains(viewer: Viewer): Promise<DirectoryDomain[]> {
  assertPublicReader(viewer);
  return loadAll();
}

export async function findDomainIdBySlug(viewer: Viewer, slug: string): Promise<string | null> {
  requireOwner(viewer);
  const rows = await getDb().select({ id: domains.id }).from(domains).where(eq(domains.slug, slug)).limit(1);
  return rows[0]?.id ?? null;
}

export async function createDomain(viewer: Viewer, input: DomainWrite): Promise<DirectoryDomain> {
  await assertOwner(viewer);
  await assertParent(input.parentId, null);
  try {
    const rows = await getDb()
      .insert(domains)
      .values({
        name: input.name,
        slug: await uniqueSlug(input.name),
        description: input.description,
        parentId: input.parentId,
        colorHex: domainColor((await loadAll()).length),
      })
      .returning();
    const row = rows[0];
    if (!row) throw new AppError(500, "服务器出错了");
    return mapDomain(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw new AppError(409, "这个领域链接已经存在");
    throw error;
  }
}

export async function deleteDomain(viewer: Viewer, slug: string): Promise<void> {
  await assertOwner(viewer);
  const rows = await getDb().select().from(domains).where(eq(domains.slug, slug)).limit(1);
  const row = rows[0];
  if (!row) throw new AppError(404, "没有找到这个领域");
  const children = await getDb().select({ id: domains.id }).from(domains).where(eq(domains.parentId, row.id)).limit(1);
  if (children.length > 0) throw new AppError(400, "请先删除子领域");
  await getDb().delete(domains).where(eq(domains.id, row.id));
}
