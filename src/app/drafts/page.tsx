import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteShell } from "@/components/site-shell";
import { formatDate } from "@/lib/format";
import { getViewer } from "@/server/auth/viewer";
import { listDrafts } from "@/server/repositories/notes";
import { loadDirectory } from "@/server/shell";

export const metadata: Metadata = { title: "草稿" };

export default async function DraftsPage() {
  const viewer = await getViewer();
  if (viewer.role !== "owner") redirect("/login?next=/drafts");
  const [directory, drafts] = await Promise.all([loadDirectory(viewer), listDrafts(viewer)]);
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      aside={<p className="text-sm leading-6 text-muted-foreground">草稿只在这里和编辑页出现。左边的目录仍然只有已发布的文章。</p>}
    >
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-heading text-4xl">草稿</h1>
        <Link href="/write" className="text-sm text-primary">
          写一篇
        </Link>
      </div>
      {drafts.length === 0 ? (
        <p className="mt-6 text-muted-foreground">没有草稿。</p>
      ) : (
        <ul className="mt-6 divide-y divide-border">
          {drafts.map((note) => (
            <li key={note.id} className="py-4">
              <Link href={`/write/${encodeURIComponent(note.slug)}`} className="font-heading text-2xl hover:text-primary">
                {note.title || "无标题"}
              </Link>
              <p className="mt-1 text-xs text-muted-foreground">更新于 {formatDate(note.updatedAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </SiteShell>
  );
}
