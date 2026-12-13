import "server-only";
import { eq } from "drizzle-orm";
import type { Viewer } from "../auth/viewer";
import { requireAccount } from "../auth/viewer";
import { getDb, getSql } from "../db";
import { rowsOf, textOf } from "../db/rows";
import { noteChunks, notes } from "../db/schema";
import { formatVector } from "@/lib/vector";
import { keywordPatterns } from "@/lib/search-needles";

export type RetrievedChunk = {
  id: string;
  noteId: string;
  title: string;
  slug: string;
  headingPath: string;
  content: string;
};

// Member isolation is the SQL predicate below. It is not a prompt rule.
export const MEMBER_VECTOR_SQL = `
SELECT note_chunks.id, note_chunks.note_id, note_chunks.content, note_chunks.heading_path,
       notes.title, notes.slug
FROM note_chunks
INNER JOIN notes ON notes.id = note_chunks.note_id
WHERE notes.is_published = true
  AND note_chunks.embedding IS NOT NULL
  AND ($1::uuid IS NULL OR notes.domain_id = $1::uuid)
ORDER BY note_chunks.embedding <=> $2::vector
LIMIT $3
`;

export const MEMBER_KEYWORD_SQL = `
SELECT note_chunks.id, note_chunks.note_id, note_chunks.content, note_chunks.heading_path,
       notes.title, notes.slug
FROM note_chunks
INNER JOIN notes ON notes.id = note_chunks.note_id
WHERE notes.is_published = true
  AND ($1::uuid IS NULL OR notes.domain_id = $1::uuid)
  AND (
    ($2::text IS NOT NULL AND note_chunks.content ILIKE $2 ESCAPE '\\')
    OR ($3::text IS NOT NULL AND note_chunks.content ILIKE $3 ESCAPE '\\')
    OR ($4::text IS NOT NULL AND note_chunks.content ILIKE $4 ESCAPE '\\')
    OR ($5::text IS NOT NULL AND note_chunks.content ILIKE $5 ESCAPE '\\')
  )
LIMIT $6
`;

export const OWNER_VECTOR_SQL = `
SELECT note_chunks.id, note_chunks.note_id, note_chunks.content, note_chunks.heading_path,
       notes.title, notes.slug
FROM note_chunks
INNER JOIN notes ON notes.id = note_chunks.note_id
WHERE note_chunks.embedding IS NOT NULL
  AND notes.author_id = $4::uuid
  AND ($1::uuid IS NULL OR notes.domain_id = $1::uuid)
ORDER BY note_chunks.embedding <=> $2::vector
LIMIT $3
`;

export const OWNER_KEYWORD_SQL = `
SELECT note_chunks.id, note_chunks.note_id, note_chunks.content, note_chunks.heading_path,
       notes.title, notes.slug
FROM note_chunks
INNER JOIN notes ON notes.id = note_chunks.note_id
WHERE notes.author_id = $7::uuid
  AND ($1::uuid IS NULL OR notes.domain_id = $1::uuid)
  AND (
    ($2::text IS NOT NULL AND note_chunks.content ILIKE $2 ESCAPE '\\')
    OR ($3::text IS NOT NULL AND note_chunks.content ILIKE $3 ESCAPE '\\')
    OR ($4::text IS NOT NULL AND note_chunks.content ILIKE $4 ESCAPE '\\')
    OR ($5::text IS NOT NULL AND note_chunks.content ILIKE $5 ESCAPE '\\')
  )
LIMIT $6
`;

export function chunkQuerySql(audience: "member" | "owner", kind: "vector" | "keyword"): string {
  if (audience === "member" && kind === "vector") return MEMBER_VECTOR_SQL;
  if (audience === "member" && kind === "keyword") return MEMBER_KEYWORD_SQL;
  if (audience === "owner" && kind === "vector") return OWNER_VECTOR_SQL;
  return OWNER_KEYWORD_SQL;
}

function audienceOf(viewer: Viewer): "member" | "owner" {
  requireAccount(viewer);
  return viewer.role === "member" ? "member" : "owner";
}

async function queryRows(sqlText: string, parameters: Array<string | number | null>): Promise<Array<Record<string, unknown>>> {
  const result = (await getSql().unsafe(sqlText, parameters)) as unknown;
  return rowsOf(result);
}

function mapChunk(row: Record<string, unknown>): RetrievedChunk | null {
  const id = textOf(row, "id");
  const noteId = textOf(row, "note_id");
  const title = textOf(row, "title");
  const slug = textOf(row, "slug");
  if (!id || !noteId || !title || !slug) return null;
  return {
    id,
    noteId,
    title,
    slug,
    headingPath: textOf(row, "heading_path"),
    content: textOf(row, "content"),
  };
}

function mergeHits(primary: RetrievedChunk[], secondary: RetrievedChunk[], limit: number): RetrievedChunk[] {
  const seen = new Set<string>();
  const merged: RetrievedChunk[] = [];
  for (const hit of [...primary, ...secondary]) {
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    merged.push(hit);
    if (merged.length >= limit) break;
  }
  return merged;
}

export async function searchChunks(
  viewer: Viewer,
  query: string,
  options: { domainId: string | null; limit: number; queryVector: number[] | null },
): Promise<RetrievedChunk[]> {
  const audience = audienceOf(viewer);
  const limit = Math.min(Math.max(Math.trunc(options.limit), 1), 20);
  const domainId = options.domainId;
  const authorId = viewer.role === "owner" ? viewer.userId : null;
  let vectorHits: RetrievedChunk[] = [];
  if (options.queryVector && options.queryVector.length > 0) {
    const parameters: Array<string | number | null> =
      audience === "owner"
        ? [domainId, formatVector(options.queryVector), limit, authorId]
        : [domainId, formatVector(options.queryVector), limit];
    const rows = await queryRows(chunkQuerySql(audience, "vector"), parameters);
    vectorHits = rows.flatMap((row) => {
      const chunk = mapChunk(row);
      return chunk ? [chunk] : [];
    });
  }
  const patterns = keywordPatterns(query);
  let keywordHits: RetrievedChunk[] = [];
  if (patterns.some((pattern) => pattern !== null)) {
    const parameters: Array<string | number | null> =
      audience === "owner" ? [domainId, ...patterns, limit, authorId] : [domainId, ...patterns, limit];
    const rows = await queryRows(chunkQuerySql(audience, "keyword"), parameters);
    keywordHits = rows.flatMap((row) => {
      const chunk = mapChunk(row);
      return chunk ? [chunk] : [];
    });
  }
  return mergeHits(keywordHits, vectorHits, limit);
}

export async function readNoteForIngest(noteId: string): Promise<{ id: string; content: string; updatedAt: Date } | null> {
  const rows = await getDb()
    .select({ id: notes.id, content: notes.content, updatedAt: notes.updatedAt })
    .from(notes)
    .where(eq(notes.id, noteId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listNoteIds(): Promise<string[]> {
  const rows = await getDb().select({ id: notes.id }).from(notes);
  return rows.map((row) => row.id);
}

export async function replaceNoteChunks(
  noteId: string,
  seen: { content: string; updatedAt: Date },
  chunks: Array<{ chunkIndex: number; headingPath: string; content: string; embedding: number[] | null }>,
): Promise<number> {
  return getDb().transaction(async (tx) => {
    const current = await tx
      .select({ content: notes.content, updatedAt: notes.updatedAt })
      .from(notes)
      .where(eq(notes.id, noteId))
      .for("update")
      .limit(1);
    const live = current[0];
    if (!live || live.content !== seen.content || live.updatedAt.getTime() !== seen.updatedAt.getTime()) return 0;
    await tx.delete(noteChunks).where(eq(noteChunks.noteId, noteId));
    if (chunks.length === 0) return 0;
    await tx.insert(noteChunks).values(
      chunks.map((chunk) => ({
        noteId,
        chunkIndex: chunk.chunkIndex,
        headingPath: chunk.headingPath,
        content: chunk.content,
        embedding: chunk.embedding,
        updatedAt: new Date(),
      })),
    );
    return chunks.length;
  });
}
