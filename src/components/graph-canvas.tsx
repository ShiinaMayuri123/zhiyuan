"use client";

import dynamic from "next/dynamic";
import type { GraphPayload } from "@/lib/graph";

const StarGraph = dynamic(() => import("./star-graph").then((mod) => mod.StarGraph), {
  ssr: false,
  loading: () => <p className="p-4 text-sm text-muted-foreground">正在铺开星图…</p>,
});

export function GraphCanvas(props: { data: GraphPayload; mode: "global" | "local"; initialQuery?: string }) {
  return <StarGraph {...props} />;
}
