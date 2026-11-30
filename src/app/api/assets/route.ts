import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { saveAsset } from "@/server/repositories/assets";

export const POST = api(async (request) => {
  const viewer = await getViewer();
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError(400, "请选择图片");
  const asset = await saveAsset(viewer, file, null);
  return jsonOk({ url: `/assets/${asset.storedName}`, storedName: asset.storedName }, 201);
});
