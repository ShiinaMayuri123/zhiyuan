import type { Metadata } from "next";
import { NoteEditor } from "@/components/note-editor";
import { redirectUnlessOwner } from "@/server/auth/page-guard";
import { getViewer } from "@/server/auth/viewer";
import { loadDirectory } from "@/server/shell";

export const metadata: Metadata = { title: "写一篇" };

export default async function WritePage() {
  const viewer = await getViewer();
  redirectUnlessOwner(viewer, "/write");
  const directory = await loadDirectory(viewer);
  return (
    <NoteEditor
      domains={directory.flatDomains.map((domain) => ({ id: domain.id, name: domain.name, depth: domain.depth }))}
      initial={{ title: "", slug: "", content: "", excerpt: "", domainId: null, status: "draft", persisted: false }}
    />
  );
}
