import Link from "next/link";
import { SiteShell } from "@/components/site-shell";
import { formatDate } from "@/lib/format";
import { getViewer } from "@/server/auth/viewer";
import { getEnv } from "@/server/env";
import { listPublished } from "@/server/repositories/notes";
import { loadDirectory } from "@/server/shell";

export default async function HomePage() {
  const viewer = await getViewer();
  const env = getEnv();
  const [directory, notes] = await Promise.all([loadDirectory(viewer), listPublished(viewer)]);
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      aside={
        <div className="space-y-3 text-sm leading-6 text-muted-foreground">
          <p>这里只列出已经发布的文章。</p>
          <p>草稿留在登录之后，不会出现在首页、目录，也不会对访客打开。</p>
        </div>
      }
    >
      <section className="border-b border-border pb-8">
        <p className="text-sm text-primary">个人知识库</p>
        <h1 className="mt-2 font-heading text-4xl tracking-tight text-balance">{env.SITE_TITLE}</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted-foreground">{env.SITE_DESCRIPTION}</p>
        <p className="mt-6 flex flex-wrap gap-4 text-sm">
          <Link href="/graph" className="text-primary">
            知识星图
          </Link>
          <Link href="/directory" className="text-primary">
            文章目录
          </Link>
          {viewer.role !== "visitor" ? (
            <Link href="/ai" data-nav="ai" className="text-primary">
              站内问答
            </Link>
          ) : null}
        </p>
      </section>
      <section className="mt-8">
        <h2 className="font-heading text-2xl">最近公开</h2>
        {notes.length === 0 ? (
          <p className="mt-4 text-muted-foreground">还没有公开的文章。</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {notes.map((note) => (
              <li key={note.id} className="py-5">
                <Link href={`/notes/${encodeURIComponent(note.slug)}`} className="group block">
                  <p className="text-xs text-muted-foreground">
                    {[note.domainName, formatDate(note.publishedAt)].filter(Boolean).join(" · ")}
                  </p>
                  <h3 className="mt-1 font-heading text-2xl group-hover:text-primary">{note.title}</h3>
                  {note.excerpt ? <p className="mt-2 text-muted-foreground">{note.excerpt}</p> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SiteShell>
  );
}
