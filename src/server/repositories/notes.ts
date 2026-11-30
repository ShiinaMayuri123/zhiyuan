import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import type { DirectoryDomain, DirectoryNote } from "@/lib/directory";
import { excerptOf } from "@/lib/excerpt";
import type { Viewer } from "../auth/viewer";
import { isOwner } from "../auth/viewer";
import { getDb } from "../db";
import { domains, notes, type NoteStatus } from "../db/schema";
import { AppError, isForeignKeyViolation, isUniqueViolation } from "../errors";
import type { NoteWrite } from "../validation";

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

function requireOwner(viewer: Viewer): asserts viewer is Extract<Viewer, { role: "owner" }> {
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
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
  if (viewer.role !== "visitor" && viewer.role !== "owner") throw new AppError(401, "请先登录");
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
  if (viewer.role !== "visitor" && viewer.role !== "owner") throw new AppError(401, "请先登录");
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
    excerpt: excerptOf(input.content),
    domainId: input.domainId,
    updatedAt: new Date(),
  };
  try {
    const rows = existingId
      ? await getDb().update(notes).set(values).where(and(eq(notes.id, existingId), eq(notes.authorId, viewer.userId))).returning()
      : await getDb()
          .insert(notes)
          .values({ ...values, authorId: viewer.userId, status: "draft" })
          .returning();
    const row = rows[0];
    if (!row) throw new AppError(404, "没有找到这篇文章");
    return mapNote(row);
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueViolation(error)) throw new AppError(409, "这个链接已经有文章用了");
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
  const rows = await getDb()
    .update(notes)
    .set({
      status: published ? "published" : "draft",
      publishedAt: published ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(notes.id, current.id))
    .returning();
  const row = rows[0];
  if (!row) throw new AppError(404, "没有找到这篇文章");
  return mapNote(row);
}

export async function deleteNote(viewer: Viewer, slug: string): Promise<void> {
  requireOwner(viewer);
  const current = await getNoteBySlug(viewer, slug);
  if (!current) throw new AppError(404, "没有找到这篇文章");
  await getDb().delete(notes).where(eq(notes.id, current.id));
}

export function toEditorNote(note: NoteRecord) {
  return {
    title: note.title,
    slug: note.slug,
    content: note.content,
    domainId: note.domainId,
    status: note.status,
    updatedAt: note.updatedAt.toISOString(),
    publishedAt: note.publishedAt ? note.publishedAt.toISOString() : null,
  };
}
