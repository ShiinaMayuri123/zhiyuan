import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { renderMarkdown } from "@/server/markdown";
import { previewSchema } from "@/server/validation";
import { isOwner } from "@/server/auth/viewer";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  if (!isOwner(viewer)) throw new AppError(401, "请先登录");
  const input = previewSchema.parse(await request.json());
  const rendered = await renderMarkdown(input.content);
  return jsonOk(rendered);
});
