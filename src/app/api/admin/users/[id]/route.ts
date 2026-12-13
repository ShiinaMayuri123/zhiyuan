import { z } from "zod";
import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { updateMember } from "@/server/repositories/access";
import { memberUpdateSchema } from "@/server/validation";

export const PATCH = api(async (request, context) => {
  const viewer = await getViewer();
  const params = await context.params;
  const id = z.uuid("标识无效").parse(params.id);
  const patch = memberUpdateSchema.parse(await request.json());
  await updateMember(viewer, id, patch);
  return jsonOk({ ok: true });
});
