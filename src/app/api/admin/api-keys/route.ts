import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { createApiKey } from "@/server/repositories/access";
import { apiKeyCreateSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const input = apiKeyCreateSchema.parse(await request.json());
  const created = await createApiKey(viewer, input);
  return jsonOk({ apiKey: created }, 201);
});
