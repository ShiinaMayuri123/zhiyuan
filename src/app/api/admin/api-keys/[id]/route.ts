import { z } from "zod";
import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { revokeApiKey } from "@/server/repositories/access";

export const POST = api(async (request, context) => {
  const viewer = await getViewer();
  const params = await context.params;
  const id = z.uuid("标识无效").parse(params.id);
  z.object({ action: z.literal("revoke") }).parse(await request.json());
  await revokeApiKey(viewer, id);
  return jsonOk({ ok: true });
});
