import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { UNCATEGORIZED_COLOR, UNCATEGORIZED_DOMAIN_ID, normalizeHex } from "@/lib/domain-color";
import type { Backlink, GraphLegendItem, GraphLink, GraphNode, GraphPayload } from "@/lib/graph";
import type { Viewer } from "../auth/viewer";
import { isOwner } from "../auth/viewer";
import { getDb } from "../db";
import { domains, noteLinks, notes, type NoteStatus } from "../db/schema";
import { AppError } from "../errors";

type NoteRow = {
  id: string;
  title: string;
  slug: string;
  status: NoteStatus;
  authorId: string;
  domainId: string | null;
  domainName: string | null;
  colorHex: string | null;
};

function assertReader(viewer: Viewer): void {
  if (viewer.role !== "visitor" && viewer.role !== "owner") throw new AppError(401, "请先登录");
}

function mayRead(viewer: Viewer, row: { status: NoteStatus; authorId: string }): boolean {
  if (row.status !== "published" && !isOwner(viewer)) return false;
  if (isOwner(viewer) && row.authorId !== viewer.userId) return false;
  return true;
}

function toNode(row: NoteRow): GraphNode {
  const categorized = row.domainId !== null;
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    color: categorized ? normalizeHex(row.colorHex) : UNCATEGORIZED_COLOR,
    degree: 0,
    domainKey: row.domainId ?? UNCATEGORIZED_DOMAIN_ID,
    domainName: categorized ? row.domainName : "未归类",
    status: row.status,
  };
}

function withDegree(nodes: GraphNode[], links: GraphLink[]): GraphNode[] {
  const neighbors = new Map<string, Set<string>>();
  for (const node of nodes) neighbors.set(node.id, new Set());
  for (const link of links) {
    if (link.source === link.target) continue;
    neighbors.get(link.source)?.add(link.target);
    neighbors.get(link.target)?.add(link.source);
  }
  return nodes.map((node) => ({ ...node, degree: neighbors.get(node.id)?.size ?? 0 }));
}

function legendFrom(nodes: GraphNode[]): GraphLegendItem[] {
  const items = new Map<string, GraphLegendItem>();
  for (const node of nodes) {
    items.set(node.domainKey, {
      id: node.domainKey,
      name: node.domainName ?? "未归类",
      color: node.color,
    });
  }
  return [...items.values()].sort((a, b) => a.name.localeCompare(b.name, "zh"));
}

function pack(nodes: GraphNode[], links: GraphLink[], centerId?: string): GraphPayload {
  const unique = new Map<string, GraphLink>();
  for (const link of links) {
    if (!link.source || !link.target || link.source === link.target) continue;
    unique.set(`${link.source}>${link.target}`, link);
  }
  const edgeList = [...unique.values()];
  return {
    centerId,
    nodes: withDegree(nodes, edgeList),
    links: edgeList,
    legend: legendFrom(nodes),
  };
}

export async function getGlobalGraph(viewer: Viewer): Promise<GraphPayload> {
  assertReader(viewer);
  const where = isOwner(viewer) ? eq(notes.authorId, viewer.userId) : eq(notes.status, "published");
  const noteRows = await getDb()
    .select({
      id: notes.id,
      title: notes.title,
      slug: notes.slug,
      status: notes.status,
      authorId: notes.authorId,
      domainId: notes.domainId,
      domainName: domains.name,
      colorHex: domains.colorHex,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(where);
  const visible = new Map(noteRows.map((row) => [row.id, toNode(row)]));
  if (visible.size === 0) return pack([], []);

  const source = alias(notes, "link_source");
  const target = alias(notes, "link_target");
  const linkFilter = isOwner(viewer)
    ? and(eq(source.authorId, viewer.userId), eq(target.authorId, viewer.userId), isNotNull(noteLinks.targetNoteId))
    : and(eq(source.status, "published"), eq(target.status, "published"));
  const linkRows = await getDb()
    .select({ sourceId: noteLinks.sourceNoteId, targetId: noteLinks.targetNoteId })
    .from(noteLinks)
    .innerJoin(source, eq(noteLinks.sourceNoteId, source.id))
    .innerJoin(target, eq(noteLinks.targetNoteId, target.id))
    .where(linkFilter);
  const links: GraphLink[] = [];
  for (const row of linkRows) {
    if (!row.targetId || !visible.has(row.sourceId) || !visible.has(row.targetId)) continue;
    links.push({ source: row.sourceId, target: row.targetId });
  }
  return pack([...visible.values()], links);
}

export async function getNoteGraph(
  viewer: Viewer,
  noteId: string,
): Promise<{ graph: GraphPayload; backlinks: Backlink[] } | null> {
  assertReader(viewer);
  const centerRows = await getDb()
    .select({
      id: notes.id,
      title: notes.title,
      slug: notes.slug,
      status: notes.status,
      authorId: notes.authorId,
      domainId: notes.domainId,
      domainName: domains.name,
      colorHex: domains.colorHex,
    })
    .from(notes)
    .leftJoin(domains, eq(notes.domainId, domains.id))
    .where(eq(notes.id, noteId))
    .limit(1);
  const center = centerRows[0];
  if (!center || !mayRead(viewer, center)) return null;

  const neighborSelect = {
    id: notes.id,
    title: notes.title,
    slug: notes.slug,
    status: notes.status,
    authorId: notes.authorId,
    domainId: notes.domainId,
    domainName: domains.name,
    colorHex: domains.colorHex,
  };
  const [outgoing, incoming] = await Promise.all([
    getDb()
      .select(neighborSelect)
      .from(noteLinks)
      .innerJoin(notes, eq(noteLinks.targetNoteId, notes.id))
      .leftJoin(domains, eq(notes.domainId, domains.id))
      .where(eq(noteLinks.sourceNoteId, center.id)),
    getDb()
      .select(neighborSelect)
      .from(noteLinks)
      .innerJoin(notes, eq(noteLinks.sourceNoteId, notes.id))
      .leftJoin(domains, eq(notes.domainId, domains.id))
      .where(eq(noteLinks.targetNoteId, center.id)),
  ]);

  const nodes = new Map<string, GraphNode>([[center.id, toNode(center)]]);
  const links: GraphLink[] = [];
  for (const row of outgoing) {
    if (row.id === center.id || !mayRead(viewer, row)) continue;
    nodes.set(row.id, toNode(row));
    links.push({ source: center.id, target: row.id });
  }
  const backlinks: Backlink[] = [];
  const seenBacklinks = new Set<string>();
  for (const row of incoming) {
    if (row.id === center.id || !mayRead(viewer, row)) continue;
    nodes.set(row.id, toNode(row));
    links.push({ source: row.id, target: center.id });
    if (seenBacklinks.has(row.id)) continue;
    seenBacklinks.add(row.id);
    backlinks.push({ title: row.title, slug: row.slug, status: row.status });
  }
  backlinks.sort((a, b) => a.title.localeCompare(b.title, "zh"));
  return { graph: pack([...nodes.values()], links, center.id), backlinks };
}
