import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { NoteEditor } from "@/components/note-editor";
import { getViewer } from "@/server/auth/viewer";
import { getNoteBySlug } from "@/server/repositories/notes";
import { loadDirectory } from "@/server/shell";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return { title: `编辑 ${decodeURIComponent(slug)}` };
}

export default async function EditPage({ params }: Params) {
  const viewer = await getViewer();
  if (viewer.role !== "owner") {
    const { slug } = await params;
    redirect(`/login?next=/write/${encodeURIComponent(slug)}`);
  }
  const { slug } = await params;
  const note = await getNoteBySlug(viewer, decodeURIComponent(slug));
  if (!note) notFound();
  const directory = await loadDirectory(viewer);
  return (
    <NoteEditor
      domains={directory.flatDomains.map((domain) => ({ id: domain.id, name: domain.name, depth: domain.depth }))}
      initial={{
        title: note.title,
        slug: note.slug,
        content: note.content,
        domainId: note.domainId,
        status: note.status,
        persisted: true,
      }}
    />
  );
}
