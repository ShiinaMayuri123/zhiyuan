import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalGraph } from "@/components/local-graph";
import { MarkdownView } from "@/components/markdown-view";
import { PublishToggle } from "@/components/publish-toggle";
import { SiteShell } from "@/components/site-shell";
import { Toc } from "@/components/toc";
import { buttonVariants } from "@/components/ui/button";
import type { GraphPayload } from "@/lib/graph";
import { formatDate } from "@/lib/format";
import { getViewer } from "@/server/auth/viewer";
import { getNoteGraph } from "@/server/repositories/graph";
import { getNoteBySlug } from "@/server/repositories/notes";
import { renderNoteContent } from "@/server/services/render-note";
import { loadDirectory } from "@/server/shell";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const note = await getNoteBySlug(await getViewer(), decodeURIComponent(slug));
  if (!note) return { title: "没有找到" };
  return {
    title: note.title,
    robots: note.status === "draft" ? { index: false, follow: false } : undefined,
  };
}

export default async function NotePage({ params }: Params) {
  const { slug } = await params;
  const viewer = await getViewer();
  const note = await getNoteBySlug(viewer, decodeURIComponent(slug));
  if (!note) notFound();
  const [directory, rendered, graph] = await Promise.all([
    loadDirectory(viewer),
    renderNoteContent(viewer, note.content),
    getNoteGraph(viewer, note.id),
  ]);
  const local = graph?.graph ?? emptyGraph(note.id);
  const backlinks = graph?.backlinks ?? [];
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      currentSlug={note.slug}
      aside={
        <div className="space-y-8">
          <LocalGraph data={local} />
          <div>
            <p className="mb-3 text-xs tracking-[0.18em] text-muted-foreground">大纲</p>
            <Toc items={rendered.toc} />
          </div>
        </div>
      }
    >
      {rendered.toc.length > 0 ? (
        <details className="mb-6 rounded-lg border border-border bg-card p-3 lg:hidden">
          <summary className="cursor-pointer text-sm">本页目录</summary>
          <div className="mt-3">
            <Toc items={rendered.toc} />
          </div>
        </details>
      ) : null}
      <article>
        {note.status === "draft" ? (
          <p className="mb-4 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-primary">
            这是草稿，访客看不到。
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {note.status === "published" ? formatDate(note.publishedAt) : `更新于 ${formatDate(note.updatedAt)}`}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-heading text-4xl tracking-tight text-balance">{note.title}</h1>
          {viewer.role === "owner" ? (
            <span className="flex flex-wrap items-center gap-2">
              <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/write/${encodeURIComponent(note.slug)}`}>
                编辑
              </Link>
              <PublishToggle slug={note.slug} published={note.status === "published"} />
            </span>
          ) : null}
        </div>
        <div className="mt-6">
          <MarkdownView html={rendered.html} />
        </div>
        <div className="mt-10 lg:hidden">
          <LocalGraph data={local} />
        </div>
        <section className="mt-12 border-t border-border pt-6">
          <h2 className="font-heading text-2xl">引用了本篇的笔记</h2>
          {backlinks.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">还没有其他笔记引用这篇。</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {backlinks.map((item) => (
                <li key={item.slug}>
                  <Link href={`/notes/${encodeURIComponent(item.slug)}`} className="text-primary">
                    {item.title}
                  </Link>
                  {item.status === "draft" ? <span className="ml-2 text-xs text-muted-foreground">草稿</span> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </article>
    </SiteShell>
  );
}

function emptyGraph(centerId: string): GraphPayload {
  return { centerId, nodes: [], links: [], legend: [] };
}
