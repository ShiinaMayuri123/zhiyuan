import { readFile } from "node:fs/promises";
import { getViewer } from "@/server/auth/viewer";
import { assetPath, getAssetByStoredName } from "@/server/repositories/assets";

export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const asset = await getAssetByStoredName(await getViewer(), decodeURIComponent(name));
  if (!asset) return new Response("没有找到", { status: 404 });
  try {
    const bytes = await readFile(assetPath(asset.storedName));
    return new Response(bytes, {
      headers: {
        "content-type": asset.mimeType,
        "content-length": String(bytes.length),
        "cache-control": asset.publiclyReadable
          ? "public, max-age=31536000, immutable"
          : "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("没有找到", { status: 404 });
  }
}
