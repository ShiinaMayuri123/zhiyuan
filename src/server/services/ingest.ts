import "server-only";
import { chunkMarkdown } from "@/lib/chunk";
import { readNoteForIngest, replaceNoteChunks, listNoteIds } from "../repositories/chunks";
import { embedTexts, llmConfigured } from "./llm";
import { trackIngest } from "./ingest-queue";

export async function ingestNote(noteId: string): Promise<number> {
  const note = await readNoteForIngest(noteId);
  if (!note) return 0;
  // Drop stale chunks before embedding so a failed API call cannot leave old text searchable.
  await replaceNoteChunks(note.id, { content: note.content, updatedAt: note.updatedAt }, []);
  const pieces = chunkMarkdown(note.content);
  const embeddings = pieces.length === 0 ? null : await embedTexts(pieces.map((piece) => piece.content));
  return replaceNoteChunks(
    note.id,
    { content: note.content, updatedAt: note.updatedAt },
    pieces.map((piece, index) => ({
      chunkIndex: piece.chunkIndex,
      headingPath: piece.headingPath,
      content: piece.content,
      embedding: embeddings?.[index] ?? null,
    })),
  );
}

export function scheduleNoteIngest(noteId: string): void {
  const job = ingestNote(noteId).then(
    () => undefined,
    (error: unknown) => {
      console.error("note ingest failed", error instanceof Error ? error.message : "error");
    },
  );
  trackIngest(job);
}

export async function rebuildAllChunks(): Promise<{ notes: number; chunks: number; embedded: boolean; failures: number }> {
  const ids = await listNoteIds();
  let chunks = 0;
  let failures = 0;
  for (const id of ids) {
    try {
      chunks += await ingestNote(id);
    } catch (error: unknown) {
      failures += 1;
      console.error("rebuild chunk failed", error instanceof Error ? error.message : "error");
    }
  }
  return { notes: ids.length, chunks, embedded: llmConfigured(), failures };
}
