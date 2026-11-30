import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DomainManager } from "@/components/domain-manager";
import { SiteShell } from "@/components/site-shell";
import { getViewer } from "@/server/auth/viewer";
import { loadDirectory } from "@/server/shell";

export const metadata: Metadata = { title: "领域" };

export default async function DomainsPage() {
  const viewer = await getViewer();
  if (viewer.role !== "owner") redirect("/login?next=/domains");
  const directory = await loadDirectory(viewer);
  return (
    <SiteShell
      tree={directory.tree}
      uncategorized={directory.uncategorized}
      aside={<p className="text-sm leading-6 text-muted-foreground">领域是目录的文件夹。文章发布后才会挂到左边的树上。</p>}
    >
      <h1 className="font-heading text-4xl">领域</h1>
      <p className="mt-3 text-muted-foreground">用领域把公开文章收成目录。删除领域不会删除文章。</p>
      <div className="mt-8">
        <DomainManager domains={directory.flatDomains} />
      </div>
    </SiteShell>
  );
}
