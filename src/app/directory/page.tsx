import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site-shell";
import type { DirectoryNode } from "@/lib/directory";
import { getViewer } from "@/server/auth/viewer";
import { loadDirectory } from "@/server/shell";

export const metadata: Metadata = { title: "目录" };

export default async function DirectoryPage() {
  const viewer = await getViewer();
  const directory = await loadDirectory(viewer);
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      aside={<p className="text-sm leading-6 text-muted-foreground">目录只收录已发布的文章。草稿不会出现在这棵树里。</p>}
    >
      <h1 className="font-heading text-4xl">目录</h1>
      <p className="mt-3 text-muted-foreground">按领域阅读已经公开的笔记。</p>
      <div className="mt-8 space-y-8">
        {directory.tree.length === 0 && directory.uncategorized.length === 0 ? (
          <p className="text-muted-foreground">目录是空的。</p>
        ) : null}
        {directory.tree.map((node) => (
          <DomainSection key={node.id} node={node} />
        ))}
        {directory.uncategorized.length > 0 ? (
          <section>
            <h2 className="font-heading text-2xl">未归类</h2>
            <NoteList notes={directory.uncategorized} />
          </section>
        ) : null}
      </div>
    </SiteShell>
  );
}

function DomainSection({ node }: { node: DirectoryNode }) {
  return (
    <section id={`domain-${node.slug}`} className={node.depth > 0 ? "ml-4 border-l border-border pl-4" : undefined}>
      <h2 className="font-heading text-2xl">{node.name}</h2>
      {node.description ? <p className="mt-1 text-sm text-muted-foreground">{node.description}</p> : null}
      <NoteList notes={node.notes} />
      {node.children.map((child) => (
        <div key={child.id} className="mt-6">
          <DomainSection node={child} />
        </div>
      ))}
    </section>
  );
}

function NoteList({ notes }: { notes: { title: string; slug: string }[] }) {
  if (notes.length === 0) return <p className="mt-2 text-sm text-muted-foreground">这个领域还没有公开文章。</p>;
  return (
    <ul className="mt-3 space-y-2">
      {notes.map((note) => (
        <li key={note.slug}>
          <Link className="hover:text-primary" href={`/notes/${encodeURIComponent(note.slug)}`}>
            {note.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}
