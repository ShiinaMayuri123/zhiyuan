import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { createInvite } from "@/server/repositories/access";
import { inviteCreateSchema } from "@/server/validation";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const input = inviteCreateSchema.parse(await request.json());
  const invite = await createInvite(viewer, { maxUses: input.maxUses, expiresInDays: input.expiresInDays ?? null });
  return jsonOk({ invite }, 201);
});
