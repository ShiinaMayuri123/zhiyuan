import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { deleteDomain } from "@/server/repositories/domains";

export const DELETE = api(async (_request, context) => {
  const viewer = await getViewer();
  const params = await context.params;
  const slug = params.slug;
  if (!slug) throw new AppError(404, "没有找到这个领域");
  await deleteDomain(viewer, decodeURIComponent(slug));
  return jsonOk({ ok: true });
});
