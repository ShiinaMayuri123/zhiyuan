import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/note-editor";
import { redirectUnlessOwner } from "@/server/auth/page-guard";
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
  const { slug } = await params;
  redirectUnlessOwner(viewer, `/write/${encodeURIComponent(slug)}`);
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
        excerpt: note.excerpt,
        domainId: note.domainId,
        status: note.status,
        persisted: true,
      }}
    />
  );
}
