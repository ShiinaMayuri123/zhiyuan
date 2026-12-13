import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DirectoryDomain, DirectoryNote } from "@/lib/directory";
import { publicSummary } from "@/lib/llms-format";
import { suggestSlug } from "@/lib/slug";
import type { Viewer } from "../auth/viewer";
import { assertPublicReader, isOwner, requireOwner } from "../auth/viewer";
import { getDb } from "../db";
import { domains, notes, type NoteStatus } from "../db/schema";
import { normalizeHex } from "@/lib/domain-color";
import { AppError, isForeignKeyViolation, isUniqueViolation, uniqueConstraint } from "../errors";
import { invalidatePublicTextCache } from "../public-text-cache";
import { scheduleNoteIngest } from "../services/ingest";
import { syncNoteLinks } from "../services/note-links";
import type { NoteWrite } from "../validation";
import { deleteAssetsForNote } from "./assets";

export type NoteRecord = {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  status: NoteStatus;
  publishedAt: Date | null;
  domainId: string | null;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type NoteSummary = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  status: NoteStatus;
  publishedAt: Date | null;
  updatedAt: Date;
  domainId: string | null;
  domainName: string | null;
  domainSlug: string | null;
};

export type BackupNote = NoteRecord & { domainSlug: string | null };

export type PublishedCorpusNote = {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  domainId: string | null;
  domainName: string | null;
  domainSort: number | null;
};

function mapNote(row: typeof notes.$inferSelect): NoteRecord {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: row.content,
    excerpt: row.excerpt,
    status: row.status,
    publishedAt: row.publishedAt,
    domainId: row.domainId,
    authorId: row.authorId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function slugTaken(slug: string, exceptId?: string): Promise<boolean> {
  const filters = exceptId ? and(eq(notes.slug, slug), ne(notes.id, exceptId)) : eq(notes.slug, slug);
  const rows = await getDb().select({ id: notes.id }).from(notes).where(filters).limit(1);
  return rows.length > 0;
}

async function noteGate(slug: string) {
  const gate = await getDb()
    .select({ id: notes.id, status: notes.status, authorId: notes.authorId })
    .from(notes)
    .where(eq(notes.slug, slug))
    .limit(1);
  return gate[0] ?? null;
}

function viewerMayRead(
  viewer: Viewer,
  gate: { status: NoteStatus; authorId: string },
): boolean {
  if (gate.status !== "published" && !isOwner(viewer)) return false;
  if (isOwner(viewer) && gate.authorId !== viewer.userId) return false;
  return true;
}

export async function canViewNote(viewer: Viewer, slug: string): Promise<boolean> {
  const gate = await noteGate(slug);
  if (!gate) return false;
  return viewerMayRead(viewer, gate);
}

export async function getNoteBySlug(viewer: Viewer, slug: string): Promise<NoteRecord | null> {
  const gate = await noteGate(slug);
  if (!gate || !viewerMayRead(viewer, gate)) return null;
  const rows = await getDb().select().from(notes).where(eq(notes.id, gate.id)).limit(1);
  const row = rows[0];
  return row ? mapNote(row) : null;
}

export async function listPublished(viewer: Viewer): Promise<NoteSummary[]> {
  assertPublicReader(viewer);
  const rows = await getDb()
    .select({
      id: notes.id,
      title: notes.title,
      slug: notes.slug,
      excerpt: notes.excerpt,
      status: notes.status,
      publishedAt: notes.publishedAt,
      updatedAt: notes.updatedAt,
      domainId: notes.domainId,
      domainName: domains.name,
      domainSlug: domains.slug,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(eq(notes.status, "published"))
    .orderBy(desc(notes.publishedAt), desc(notes.updatedAt));
  return rows;
}

export async function listDrafts(viewer: Viewer): Promise<NoteSummary[]> {
  requireOwner(viewer);
  const rows = await getDb()
    .select({
      id: notes.id,
      title: notes.title,
      slug: notes.slug,
      excerpt: notes.excerpt,
      status: notes.status,
      publishedAt: notes.publishedAt,
      updatedAt: notes.updatedAt,
      domainId: notes.domainId,
      domainName: domains.name,
      domainSlug: domains.slug,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(and(eq(notes.status, "draft"), eq(notes.authorId, viewer.userId)))
    .orderBy(desc(notes.updatedAt));
  return rows;
}

export async function listDirectory(
  viewer: Viewer,
): Promise<{ domains: DirectoryDomain[]; notes: DirectoryNote[] }> {
  assertPublicReader(viewer);
  const domainRows = await getDb().select().from(domains);
  const noteRows = await getDb()
    .select({ title: notes.title, slug: notes.slug, domainId: notes.domainId })
    .from(notes)
    .where(eq(notes.status, "published"));
  return {
    domains: domainRows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      parentId: row.parentId,
      sortOrder: row.sortOrder,
      colorHex: normalizeHex(row.colorHex),
    })),
    notes: noteRows,
  };
}

export async function listAllNotes(viewer: Viewer): Promise<BackupNote[]> {
  requireOwner(viewer);
  const rows = await getDb()
    .select({ note: notes, domainSlug: domains.slug })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(eq(notes.authorId, viewer.userId));
  return rows.map((row) => ({ ...mapNote(row.note), domainSlug: row.domainSlug }));
}

async function publishedTitleSet(extraTitle?: string): Promise<Set<string>> {
  const rows = await getDb().select({ title: notes.title }).from(notes).where(eq(notes.status, "published"));
  const titles = new Set(rows.map((row) => row.title));
  if (extraTitle?.trim()) titles.add(extraTitle.trim());
  return titles;
}

async function excerptForNote(content: string, title: string, manual: string | undefined): Promise<string> {
  const titles = await publishedTitleSet(title);
  const trimmed = manual?.trim() ?? "";
  if (trimmed) return publicSummary(trimmed, titles).slice(0, 280) || trimmed.slice(0, 280);
  return publicSummary(content, titles);
}

async function writeNote(
  viewer: Extract<Viewer, { role: "owner" }>,
  input: NoteWrite,
  existingId?: string,
): Promise<NoteRecord> {
  if (await slugTaken(input.slug, existingId)) throw new AppError(409, "这个链接已经有文章用了");
  const values = {
    title: input.title,
    slug: input.slug,
    content: input.content,
    excerpt: await excerptForNote(input.content, input.title, input.excerpt),
    domainId: input.domainId,
    updatedAt: new Date(),
  };
  try {
    const saved = await getDb().transaction(async (tx) => {
      const rows = existingId
        ? await tx
            .update(notes)
            .set(values)
            .where(and(eq(notes.id, existingId), eq(notes.authorId, viewer.userId)))
            .returning()
        : await tx
            .insert(notes)
            .values({ ...values, authorId: viewer.userId, status: "draft" })
            .returning();
      const row = rows[0];
      if (!row) throw new AppError(404, "没有找到这篇文章");
      await syncNoteLinks(tx, { id: row.id, title: row.title, content: row.content });
      return row;
    });
    invalidatePublicTextCache();
    scheduleNoteIngest(saved.id);
    return mapNote(saved);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueViolation(error) || uniqueConstraint(error)) throw new AppError(409, duplicateNoteMessage(error));
    if (isForeignKeyViolation(error)) throw new AppError(400, "领域不存在");
    throw error;
  }
}

export async function createNote(viewer: Viewer, input: NoteWrite): Promise<NoteRecord> {
  requireOwner(viewer);
  return writeNote(viewer, input);
}

export async function updateNote(viewer: Viewer, slug: string, input: NoteWrite): Promise<NoteRecord> {
  requireOwner(viewer);
  const current = await getNoteBySlug(viewer, slug);
  if (!current) throw new AppError(404, "没有找到这篇文章");
  return writeNote(viewer, input, current.id);
}

export async function setPublished(viewer: Viewer, slug: string, published: boolean): Promise<NoteRecord> {
  requireOwner(viewer);
  const current = await getNoteBySlug(viewer, slug);
  if (!current) throw new AppError(404, "没有找到这篇文章");
  // Keep a handwritten summary; only re-sanitize unpublished wikilink titles.
  const nextExcerpt = published
    ? await excerptForNote(current.content, current.title, current.excerpt)
    : current.excerpt;
  const rows = await getDb()
    .update(notes)
    .set({
      status: published ? "published" : "draft",
      // Keep the first-publish timestamp; unpublish must not wipe history.
      publishedAt: published ? (current.publishedAt ?? new Date()) : current.publishedAt,
      excerpt: nextExcerpt,
      updatedAt: new Date(),
    })
    .where(eq(notes.id, current.id))
    .returning();
  const row = rows[0];
  if (!row) throw new AppError(404, "没有找到这篇文章");
  invalidatePublicTextCache();
  scheduleNoteIngest(row.id);
  return mapNote(row);
}

export async function deleteNote(viewer: Viewer, slug: string): Promise<void> {
  requireOwner(viewer);
  const current = await getNoteBySlug(viewer, slug);
  if (!current) throw new AppError(404, "没有找到这篇文章");
  await deleteAssetsForNote(viewer, current.id);
  await getDb().delete(notes).where(eq(notes.id, current.id));
  invalidatePublicTextCache();
}

export async function listPublishedCorpus(viewer: Viewer): Promise<PublishedCorpusNote[]> {
  assertPublicReader(viewer);
  return getDb()
    .select({
      title: notes.title,
      slug: notes.slug,
      content: notes.content,
      excerpt: notes.excerpt,
      domainId: notes.domainId,
      domainName: domains.name,
      domainSort: domains.sortOrder,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(eq(notes.status, "published"))
    .orderBy(asc(domains.sortOrder), asc(notes.title));
}

export async function resolveWikilinks(
  viewer: Viewer,
  titles: string[],
): Promise<Map<string, { slug: string }>> {
  const unique = [...new Set(titles.map((title) => title.trim()).filter((title) => title.length > 0))];
  const resolved = new Map<string, { slug: string }>();
  if (unique.length === 0) return resolved;
  const rows = await getDb()
    .select({
      title: notes.title,
      slug: notes.slug,
      status: notes.status,
      authorId: notes.authorId,
    })
    .from(notes)
    .where(inArray(notes.title, unique));
  for (const row of rows) {
    if (!viewerMayRead(viewer, row)) continue;
    resolved.set(row.title, { slug: row.slug });
  }
  return resolved;
}

export async function searchTitles(
  viewer: Viewer,
  query: string,
): Promise<Array<{ title: string; status: NoteStatus }>> {
  requireOwner(viewer);
  const q = query.trim().slice(0, 120);
  const filters = [eq(notes.authorId, viewer.userId)];
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    filters.push(sql`${notes.title} ILIKE ${pattern} ESCAPE '\\'`);
  }
  return getDb()
    .select({ title: notes.title, status: notes.status })
    .from(notes)
    .where(and(...filters))
    .orderBy(desc(notes.updatedAt))
    .limit(20);
}

function duplicateNoteMessage(error: unknown): string {
  const name = uniqueConstraint(error);
  if (name === "notes_title_unique") return "已经有一篇笔记用了这个标题";
  if (errorText(error).includes("notes_title_unique")) return "已经有一篇笔记用了这个标题";
  return "这个链接已经有文章用了";
}

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.message}\n${errorText(error.cause)}`;
  return "";
}

async function uniqueSlugFromTitle(title: string): Promise<string> {
  const base = suggestSlug(title).slice(0, 60) || "note";
  if (!(await slugTaken(base))) return base;
  for (let index = 2; index < 50; index += 1) {
    const candidate = `${base}-${index}`.slice(0, 80);
    if (!(await slugTaken(candidate))) return candidate;
  }
  throw new AppError(409, "无法生成不重复的链接");
}

export async function createMcpDraft(
  viewer: Viewer,
  input: { title: string; content: string; domainId: string | null },
): Promise<NoteRecord> {
  requireOwner(viewer);
  return writeNote(viewer, {
    title: input.title,
    slug: await uniqueSlugFromTitle(input.title),
    content: input.content,
    excerpt: "",
    domainId: input.domainId,
  });
}

export async function getOwnedNote(
  viewer: Viewer,
  ref: { slug?: string; title?: string },
): Promise<NoteRecord | null> {
  requireOwner(viewer);
  const filters = [eq(notes.authorId, viewer.userId)];
  if (ref.slug) filters.push(eq(notes.slug, ref.slug));
  else if (ref.title) filters.push(eq(notes.title, ref.title));
  else return null;
  const rows = await getDb().select().from(notes).where(and(...filters)).limit(1);
  const row = rows[0];
  return row ? mapNote(row) : null;
}

export async function listNotesForOwner(
  viewer: Viewer,
  filter: { status: "all" | "draft" | "published"; domainSlug: string | null },
): Promise<Array<{ title: string; slug: string; status: NoteStatus; excerpt: string; domainSlug: string | null }>> {
  requireOwner(viewer);
  const filters = [eq(notes.authorId, viewer.userId)];
  if (filter.status === "draft" || filter.status === "published") filters.push(eq(notes.status, filter.status));
  if (filter.domainSlug) filters.push(eq(domains.slug, filter.domainSlug));
  const rows = await getDb()
    .select({
      title: notes.title,
      slug: notes.slug,
      status: notes.status,
      excerpt: notes.excerpt,
      domainSlug: domains.slug,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(and(...filters))
    .orderBy(desc(notes.updatedAt))
    .limit(100);
  return rows;
}

export function toEditorNote(note: NoteRecord) {
  return {
    title: note.title,
    slug: note.slug,
    content: note.content,
    excerpt: note.excerpt,
    domainId: note.domainId,
    status: note.status,
    updatedAt: note.updatedAt.toISOString(),
    publishedAt: note.publishedAt ? note.publishedAt.toISOString() : null,
  };
}
