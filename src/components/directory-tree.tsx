import Link from "next/link";
import type { DirectoryNode, DirectoryNote } from "@/lib/directory";

export function DirectoryTree({
  tree,
  uncategorized,
  currentSlug,
}: {
  tree: DirectoryNode[];
  uncategorized: DirectoryNote[];
  currentSlug?: string;
}) {
  if (tree.length === 0 && uncategorized.length === 0) {
    return <p className="text-sm leading-6 text-muted-foreground">目录是空的。发布文章后会出现在这里。</p>;
  }
  return (
    <nav aria-label="目录" className="text-sm">
      <ul className="space-y-4">
        {tree.map((node) => (
          <DomainBranch key={node.id} node={node} currentSlug={currentSlug} />
        ))}
      </ul>
      {uncategorized.length > 0 ? (
        <div className="mt-4">
          <p className="text-xs tracking-widest text-muted-foreground">未归类</p>
          <NoteLinks notes={uncategorized} currentSlug={currentSlug} />
        </div>
      ) : null}
    </nav>
  );
}

function DomainBranch({ node, currentSlug }: { node: DirectoryNode; currentSlug?: string }) {
  return (
    <li>
      <Link id={`domain-${node.slug}`} href={`/directory#domain-${node.slug}`} className="font-medium text-foreground">
        {node.name}
      </Link>
      <NoteLinks notes={node.notes} currentSlug={currentSlug} />
      {node.children.length > 0 ? (
        <ul className="mt-3 space-y-3 border-l border-border pl-3">
          {node.children.map((child) => (
            <DomainBranch key={child.id} node={child} currentSlug={currentSlug} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function NoteLinks({ notes, currentSlug }: { notes: DirectoryNote[]; currentSlug?: string }) {
  if (notes.length === 0) return null;
  return (
    <ul className="mt-1 space-y-1">
      {notes.map((note) => {
        const active = note.slug === currentSlug;
        return (
          <li key={note.slug}>
            <Link
              href={`/notes/${encodeURIComponent(note.slug)}`}
              aria-current={active ? "page" : undefined}
              className={active ? "text-primary" : "text-muted-foreground hover:text-foreground"}
            >
              {note.title}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
