import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";

export const GET = api(async () => {
  const viewer = await getViewer();
  if (viewer.role === "owner") return jsonOk({ role: "owner", name: viewer.name });
  return jsonOk({ role: "visitor" });
});
