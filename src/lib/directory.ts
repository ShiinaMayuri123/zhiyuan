export type DirectoryDomain = {
  id: string;
  name: string;
  slug: string;
  description: string;
  parentId: string | null;
  sortOrder: number;
  colorHex: string;
};

export type DirectoryNote = {
  title: string;
  slug: string;
  domainId: string | null;
};

export type DirectoryNode = {
  id: string;
  name: string;
  slug: string;
  description: string;
  depth: number;
  notes: DirectoryNote[];
  children: DirectoryNode[];
};

export function buildDirectory(
  domains: DirectoryDomain[],
  notes: DirectoryNote[],
): { tree: DirectoryNode[]; uncategorized: DirectoryNote[] } {
  const byParent = new Map<string | null, DirectoryDomain[]>();
  const known = new Set(domains.map((domain) => domain.id));
  for (const domain of domains) {
    const parentId = domain.parentId && known.has(domain.parentId) ? domain.parentId : null;
    const list = byParent.get(parentId) ?? [];
    list.push(domain);
    byParent.set(parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh"));
  }

  const notesByDomain = new Map<string, DirectoryNote[]>();
  const uncategorized: DirectoryNote[] = [];
  const sortedNotes = [...notes].sort((a, b) => a.title.localeCompare(b.title, "zh"));
  for (const note of sortedNotes) {
    if (!note.domainId || !known.has(note.domainId)) {
      uncategorized.push(note);
      continue;
    }
    const list = notesByDomain.get(note.domainId) ?? [];
    list.push(note);
    notesByDomain.set(note.domainId, list);
  }

  function walk(parentId: string | null, depth: number, seen: Set<string>): DirectoryNode[] {
    const list = byParent.get(parentId) ?? [];
    const nodes: DirectoryNode[] = [];
    for (const domain of list) {
      if (seen.has(domain.id)) continue;
      seen.add(domain.id);
      nodes.push({
        id: domain.id,
        name: domain.name,
        slug: domain.slug,
        description: domain.description,
        depth,
        notes: notesByDomain.get(domain.id) ?? [],
        children: walk(domain.id, depth + 1, seen),
      });
    }
    return nodes;
  }

  return { tree: walk(null, 0, new Set()), uncategorized };
}

export function flattenDomains(domains: DirectoryDomain[]): Array<DirectoryDomain & { depth: number }> {
  const { tree } = buildDirectory(domains, []);
  const out: Array<DirectoryDomain & { depth: number }> = [];
  function walk(nodes: DirectoryNode[]): void {
    for (const node of nodes) {
      const domain = domains.find((item) => item.id === node.id);
      if (domain) out.push({ ...domain, depth: node.depth });
      walk(node.children);
    }
  }
  walk(tree);
  return out;
}
