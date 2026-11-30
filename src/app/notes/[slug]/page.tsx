import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkdownView } from "@/components/markdown-view";
import { SiteShell } from "@/components/site-shell";
import { Toc } from "@/components/toc";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { getViewer } from "@/server/auth/viewer";
import { renderMarkdown } from "@/server/markdown";
import { getNoteBySlug } from "@/server/repositories/notes";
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
  const [directory, rendered] = await Promise.all([loadDirectory(viewer), renderMarkdown(note.content)]);
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      currentSlug={note.slug}
      aside={<Toc items={rendered.toc} />}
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
            <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/write/${encodeURIComponent(note.slug)}`}>
              编辑
            </Link>
          ) : null}
        </div>
        <div className="mt-6">
          <MarkdownView html={rendered.html} />
        </div>
      </article>
    </SiteShell>
  );
}
