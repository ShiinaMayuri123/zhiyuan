import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { listAccess } from "@/server/repositories/access";

export const GET = api(async () => {
  const viewer = await getViewer();
  return jsonOk(await listAccess(viewer));
});
