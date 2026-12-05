import { z } from "zod";
import { getViewer } from "@/server/auth/viewer";
import { api, jsonOk } from "@/server/http";
import { searchTitles } from "@/server/repositories/notes";

const querySchema = z.string().max(120);

export const GET = api(async (request) => {
  const viewer = await getViewer();
  const query = querySchema.parse(new URL(request.url).searchParams.get("q") ?? "");
  return jsonOk({ titles: await searchTitles(viewer, query) });
});
