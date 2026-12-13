import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";

export const GET = api(async () => {
  const viewer = await getViewer();
  if (viewer.role === "owner" || viewer.role === "member") return jsonOk({ role: viewer.role, name: viewer.name });
  return jsonOk({ role: "visitor" });
});
