import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { listSessions, quotaFor } from "@/server/repositories/chat";

export const GET = api(async () => {
  const viewer = await getViewer();
  const [sessions, quota] = await Promise.all([listSessions(viewer), quotaFor(viewer)]);
  return jsonOk({ sessions, quota });
});
