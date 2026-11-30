import { getViewer } from "@/server/auth/viewer";
import { api } from "@/server/http";
import { canViewNote } from "@/server/repositories/notes";

export const GET = api(async (_request, context) => {
  const params = await context.params;
  const slug = params.slug;
  if (!slug) return new Response(null, { status: 404 });
  const allowed = await canViewNote(await getViewer(), decodeURIComponent(slug));
  return new Response(null, { status: allowed ? 204 : 404, headers: { "cache-control": "no-store" } });
});
