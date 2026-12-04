import type { GraphPayload } from "@/lib/graph";
import { GraphCanvas } from "./graph-canvas";

export function LocalGraph({ data }: { data: GraphPayload }) {
  const neighbors = data.nodes.filter((node) => node.id !== data.centerId);
  return (
    <div data-local-graph={neighbors.map((node) => node.slug).join(" ")}>
      <p className="mb-2 text-xs tracking-[0.18em] text-muted-foreground">关系</p>
      {neighbors.length === 0 ? (
        <p className="text-sm text-muted-foreground">还没有相连的笔记。</p>
      ) : (
        <>
          <GraphCanvas data={data} mode="local" />
          <p className="mt-2 text-xs leading-5 text-muted-foreground">相连：{neighbors.map((node) => node.title).join("、")}</p>
        </>
      )}
      <ul className="sr-only">
        {neighbors.map((node) => (
          <li key={node.id}>{node.title}</li>
        ))}
      </ul>
    </div>
  );
}
