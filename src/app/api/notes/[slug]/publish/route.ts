import { revalidatePath } from "next/cache";
import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { setPublished, toEditorNote } from "@/server/repositories/notes";
import { publishSchema } from "@/server/validation";

export const POST = api(async (request, context) => {
  const viewer = await getViewer();
  const params = await context.params;
  const slug = params.slug;
  if (!slug) throw new AppError(404, "没有找到这篇文章");
  const input = publishSchema.parse(await request.json());
  const note = await setPublished(viewer, decodeURIComponent(slug), input.published);
  revalidatePath("/");
  revalidatePath("/directory");
  revalidatePath(`/notes/${note.slug}`);
  revalidatePath("/drafts");
  return jsonOk({ note: toEditorNote(note) });
});
