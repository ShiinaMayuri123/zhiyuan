import { getViewer, requireOwner } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { rebuildAllChunks } from "@/server/services/ingest";

export const maxDuration = 300;

export const POST = api(async () => {
  const viewer = await getViewer();
  requireOwner(viewer);
  return jsonOk(await rebuildAllChunks());
});
