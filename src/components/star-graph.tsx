"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ForceGraph2D, { type ForceGraphMethods, type NodeObject } from "react-force-graph-2d";
import type { GraphLink, GraphNode, GraphPayload } from "@/lib/graph";

type Methods = ForceGraphMethods<GraphNode, GraphLink>;

function endId(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") return value.id;
  return "";
}

function nodeTitle(node: NodeObject<GraphNode>): string {
  return typeof node.title === "string" ? node.title : "";
}

export function StarGraph({
  data,
  mode,
  initialQuery = "",
}: {
  data: GraphPayload;
  mode: "global" | "local";
  initialQuery?: string;
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<Methods | undefined>(undefined);
  const [size, setSize] = useState({ width: 640, height: mode === "local" ? 240 : 640 });
  const [enabled, setEnabled] = useState<string[]>(() => data.legend.map((item) => item.id));
  const [query, setQuery] = useState(initialQuery);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () => {
      const height = mode === "local" ? 240 : Math.max(520, window.innerHeight - 220);
      setSize({ width: Math.max(280, element.clientWidth), height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [mode]);

  useEffect(() => {
    setEnabled(data.legend.map((item) => item.id));
    setSettled(false);
  }, [data]);

  const visible = useMemo(() => {
    if (mode === "local") return data;
    const allow = new Set(enabled);
    const nodes = data.nodes.filter((node) => allow.has(node.domainKey));
    const ids = new Set(nodes.map((node) => node.id));
    const links = data.links
      .map((link) => ({ source: endId(link.source), target: endId(link.target) }))
      .filter((link) => ids.has(link.source) && ids.has(link.target));
    return { ...data, nodes, links };
  }, [data, enabled, mode]);

  const needle = query.trim().toLocaleLowerCase("zh-CN");
  const focusIds = useMemo(() => {
    if (mode === "local" || !needle) return null;
    return new Set(visible.nodes.filter((node) => node.title.toLocaleLowerCase("zh-CN").includes(needle)).map((node) => node.id));
  }, [mode, needle, visible.nodes]);

  const neighborIds = useMemo(() => {
    if (!hoverId) return null;
    const set = new Set<string>([hoverId]);
    for (const link of visible.links) {
      const source = endId(link.source);
      const target = endId(link.target);
      if (source === hoverId) set.add(target);
      if (target === hoverId) set.add(source);
    }
    return set;
  }, [hoverId, visible.links]);

  useEffect(() => {
    if (!focusIds || focusIds.size === 0) return;
    const id = [...focusIds][0];
    const node = visible.nodes.find((item) => item.id === id);
    const fg = fgRef.current;
    if (!node || !fg || typeof node.x !== "number" || typeof node.y !== "number") return;
    fg.centerAt(node.x, node.y, 500);
    fg.zoom(mode === "local" ? 2 : 3, 500);
  }, [focusIds, mode, visible.nodes]);

  function dimmed(id: string): boolean {
    if (neighborIds) return !neighborIds.has(id);
    if (focusIds && focusIds.size > 0) return !focusIds.has(id);
    return false;
  }

  return (
    <div className="space-y-3">
      {mode === "global" ? (
        <>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-foreground">搜索笔记，高亮并聚焦</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="输入标题"
              className="h-9 w-full max-w-sm rounded-lg border border-input bg-background px-3 text-sm"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {data.legend.map((item) => {
              const on = enabled.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${on ? "border-border bg-card" : "border-dashed border-border text-muted-foreground"}`}
                  onClick={() => setEnabled((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))}
                >
                  <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      <div ref={wrapRef} className="overflow-hidden rounded-xl border border-border bg-card">
        {visible.nodes.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">没有符合筛选的笔记。</p>
        ) : (
          <ForceGraph2D
            ref={fgRef}
            graphData={visible}
            width={size.width}
            height={size.height}
            backgroundColor="rgba(0,0,0,0)"
            nodeRelSize={5}
            nodeVal={(node) => 1 + (typeof node.degree === "number" ? node.degree : 0)}
            nodeLabel={(node) => (node.status === "draft" ? `草稿 · ${nodeTitle(node)}` : nodeTitle(node))}
            nodeColor={(node) => (dimmed(node.id ?? "") ? `${typeof node.color === "string" ? node.color : "#8A8175"}55` : typeof node.color === "string" ? node.color : "#8A8175")}
            linkColor={(link) => {
              const source = endId(link.source);
              const target = endId(link.target);
              const hot = (neighborIds && neighborIds.has(source) && neighborIds.has(target)) || (focusIds && focusIds.has(source) && focusIds.has(target));
              return hot ? "rgba(141,58,44,0.9)" : "rgba(90,70,50,0.35)";
            }}
            linkWidth={(link) => {
              const source = endId(link.source);
              const target = endId(link.target);
              return neighborIds && neighborIds.has(source) && neighborIds.has(target) ? 2 : 1;
            }}
            nodeCanvasObjectMode={() => "after"}
            nodeCanvasObject={(node, ctx, globalScale) => {
              const title = nodeTitle(node);
              if (!title) return;
              const fontSize = Math.max(11 / globalScale, 3);
              ctx.font = `${fontSize}px sans-serif`;
              ctx.textAlign = "left";
              ctx.textBaseline = "middle";
              ctx.fillStyle = dimmed(node.id ?? "") ? "rgba(42,36,28,0.28)" : "#2a241c";
              ctx.fillText(title, (node.x ?? 0) + 8, node.y ?? 0);
            }}
            onNodeHover={(node) => setHoverId(node?.id ? String(node.id) : null)}
            onNodeClick={(node) => {
              if (typeof node.slug !== "string" || !node.slug) return;
              router.push(`/notes/${encodeURIComponent(node.slug)}`);
            }}
            enableNodeDrag={mode === "global"}
            cooldownTicks={settled ? 0 : mode === "local" ? 70 : 120}
            onEngineStop={() => {
              setSettled(true);
              fgRef.current?.zoomToFit(400, mode === "local" ? 24 : 48);
            }}
            minZoom={0.4}
            maxZoom={8}
          />
        )}
      </div>
    </div>
  );
}
