import { z } from "zod";
import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { listSessionMessages } from "@/server/repositories/chat";

export const GET = api(async (_request, context) => {
  const viewer = await getViewer();
  const params = await context.params;
  const id = z.uuid("标识无效").parse(params.id);
  const messages = await listSessionMessages(viewer, id);
  if (!messages) throw new AppError(404, "没有找到这则对话");
  return jsonOk({ messages });
});
