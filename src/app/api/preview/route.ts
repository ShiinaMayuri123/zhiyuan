import { getViewer, requireOwner } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { renderNoteContent } from "@/server/services/render-note";
import { previewSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  requireOwner(viewer);
  const input = previewSchema.parse(await request.json());
  return jsonOk(await renderNoteContent(viewer, input.content));
});
