import type { Root, Text } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

export type ParsedWikilink = {
  title: string;
  display: string;
};

export type WikilinkSegment =
  | { kind: "text"; value: string }
  | { kind: "wikilink"; title: string; display: string };

const WIKILINK = /\[\[([^\[\]\n]+?)\]\]/g;

export function parseWikilinkLabel(raw: string): ParsedWikilink | null {
  const inner = raw.trim();
  if (!inner) return null;
  const pipe = inner.indexOf("|");
  const head = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
  const alias = pipe === -1 ? "" : inner.slice(pipe + 1).trim();
  const hash = head.indexOf("#");
  const title = (hash === -1 ? head : head.slice(0, hash)).trim();
  if (!title || title.length > 255) return null;
  const display = alias || title;
  if (!display) return null;
  return { title, display };
}

export function splitWikilinkText(value: string): WikilinkSegment[] {
  const parts: WikilinkSegment[] = [];
  let cursor = 0;
  for (const match of value.matchAll(WIKILINK)) {
    const label = parseWikilinkLabel(match[1] ?? "");
    const index = match.index ?? 0;
    if (!label) continue;
    if (index > cursor) parts.push({ kind: "text", value: value.slice(cursor, index) });
    parts.push({ kind: "wikilink", title: label.title, display: label.display });
    cursor = index + match[0].length;
  }
  if (cursor < value.length) parts.push({ kind: "text", value: value.slice(cursor) });
  if (parts.length === 0) parts.push({ kind: "text", value });
  return parts;
}

export function parseWikilinks(markdown: string): ParsedWikilink[] {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(markdown) as Root;
  const found = new Map<string, string>();
  visit(tree, "text", (node: Text) => {
    for (const part of splitWikilinkText(node.value)) {
      if (part.kind === "wikilink" && !found.has(part.title)) found.set(part.title, part.display);
    }
  });
  return [...found.entries()].map(([title, display]) => ({ title, display }));
}
