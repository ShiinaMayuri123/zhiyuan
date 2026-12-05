export type GraphNode = {
  id: string;
  title: string;
  slug: string;
  color: string;
  degree: number;
  domainKey: string;
  domainName: string | null;
  status: "draft" | "published";
  x?: number;
  y?: number;
};

export type GraphLink = {
  source: string;
  target: string;
};

export type GraphLegendItem = {
  id: string;
  name: string;
  color: string;
};

export type GraphPayload = {
  centerId?: string;
  nodes: GraphNode[];
  links: GraphLink[];
  legend: GraphLegendItem[];
};

export type Backlink = {
  title: string;
  slug: string;
  status: "draft" | "published";
};
