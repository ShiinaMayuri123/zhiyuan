import type { Metadata } from "next";
import Link from "next/link";
import { GraphCanvas } from "@/components/graph-canvas";
import { getViewer } from "@/server/auth/viewer";
import { getGlobalGraph } from "@/server/repositories/graph";

export const metadata: Metadata = { title: "知识星图" };

type PageProps = { searchParams: Promise<{ q?: string }> };

export default async function GraphPage({ searchParams }: PageProps) {
  const query = (await searchParams).q ?? "";
  const data = await getGlobalGraph(await getViewer());
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-4xl tracking-tight">知识星图</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">按领域开关筛选，搜索后聚焦节点。悬停会亮起相邻笔记，点击打开文章。</p>
          <p className="mt-1 text-sm text-muted-foreground lg:hidden">手机上可以双指缩放。完整星图用电脑浏览更合适。</p>
        </div>
        <Link href="/" className="text-sm text-primary">
          返回首页
        </Link>
      </div>
      <ul className="sr-only" data-graph-nodes={data.nodes.map((node) => node.slug).join(" ")}>
        {data.links.map((link) => {
          const source = byId.get(link.source);
          const target = byId.get(link.target);
          if (!source || !target) return null;
          return (
            <li key={`${source.slug}>${target.slug}`} data-graph-edge={`${source.slug}>${target.slug}`}>
              {source.title} 连接到 {target.title}
            </li>
          );
        })}
      </ul>
      {data.nodes.length === 0 ? (
        <p className="text-muted-foreground">还没有可以放上星图的笔记。</p>
      ) : (
        <GraphCanvas data={data} mode="global" initialQuery={query} />
      )}
    </div>
  );
}
