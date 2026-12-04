import { and, eq, inArray, ne } from "drizzle-orm";
import { parseWikilinks } from "@/lib/wikilink";
import type { Database } from "../db";
import { noteLinks, notes } from "../db/schema";

type LinkExecutor = Pick<Database, "delete" | "insert" | "select" | "update">;

export async function syncNoteLinks(
  db: LinkExecutor,
  note: { id: string; title: string; content: string },
): Promise<void> {
  const parsed = parseWikilinks(note.content);
  await db.delete(noteLinks).where(eq(noteLinks.sourceNoteId, note.id));
  if (parsed.length > 0) {
    const titles = parsed.map((link) => link.title);
    const matches = await db
      .select({ id: notes.id, title: notes.title })
      .from(notes)
      .where(inArray(notes.title, titles));
    const byTitle = new Map(matches.map((row) => [row.title, row.id]));
    await db.insert(noteLinks).values(
      parsed.map((link) => ({
        sourceNoteId: note.id,
        targetTitleRaw: link.title,
        targetNoteId: byTitle.get(link.title) ?? null,
      })),
    );
  }
  await db
    .update(noteLinks)
    .set({ targetNoteId: null })
    .where(and(eq(noteLinks.targetNoteId, note.id), ne(noteLinks.targetTitleRaw, note.title)));
  await db.update(noteLinks).set({ targetNoteId: note.id }).where(eq(noteLinks.targetTitleRaw, note.title));
}
