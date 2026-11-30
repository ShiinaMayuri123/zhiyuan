import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { attachAssetsInContent } from "@/server/repositories/assets";
import { createNote, toEditorNote } from "@/server/repositories/notes";
import { noteWriteSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const input = noteWriteSchema.parse(await request.json());
  const note = await createNote(viewer, input);
  await attachAssetsInContent(viewer, note.id, note.content);
  return jsonOk({ note: toEditorNote(note) }, 201);
});
