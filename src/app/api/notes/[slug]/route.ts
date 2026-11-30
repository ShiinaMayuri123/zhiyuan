import { revalidatePath } from "next/cache";
import { getViewer } from "@/server/auth/viewer";
import { AppError } from "@/server/errors";
import { api, jsonOk } from "@/server/http";
import { attachAssetsInContent } from "@/server/repositories/assets";
import { deleteNote, getNoteBySlug, toEditorNote, updateNote } from "@/server/repositories/notes";
import { noteWriteSchema } from "@/server/validation";

type Context = { params: Promise<Record<string, string>> };

async function slugFrom(context: Context): Promise<string> {
  const params = await context.params;
  const slug = params.slug;
  if (!slug) throw new AppError(404, "没有找到这篇文章");
  return decodeURIComponent(slug);
}

export const GET = api(async (_request, context) => {
  const viewer = await getViewer();
  const note = await getNoteBySlug(viewer, await slugFrom(context));
  if (!note) throw new AppError(404, "没有找到这篇文章");
  return jsonOk({ note: toEditorNote(note) });
});

export const PATCH = api(async (request, context) => {
  const viewer = await getViewer();
  const currentSlug = await slugFrom(context);
  const input = noteWriteSchema.parse(await request.json());
  const note = await updateNote(viewer, currentSlug, input);
  await attachAssetsInContent(viewer, note.id, note.content);
  revalidatePath("/");
  revalidatePath("/directory");
  revalidatePath(`/notes/${currentSlug}`);
  revalidatePath(`/notes/${note.slug}`);
  return jsonOk({ note: toEditorNote(note) });
});

export const DELETE = api(async (_request, context) => {
  const viewer = await getViewer();
  const currentSlug = await slugFrom(context);
  await deleteNote(viewer, currentSlug);
  revalidatePath("/");
  revalidatePath("/directory");
  revalidatePath(`/notes/${currentSlug}`);
  return jsonOk({ ok: true });
});
