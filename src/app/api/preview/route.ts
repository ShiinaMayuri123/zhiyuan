import { getViewer, isOwner } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { renderNoteContent } from "@/server/services/render-note";
import { previewSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
  const input = previewSchema.parse(await request.json());
  return jsonOk(await renderNoteContent(viewer, input.content));
});
