import "server-only";
import { parseWikilinks } from "@/lib/wikilink";
import type { Viewer } from "../auth/viewer";
import { renderMarkdown, type TocItem } from "../markdown";
import { resolveWikilinks } from "../repositories/notes";

export async function renderNoteContent(
  viewer: Viewer,
  content: string,
): Promise<{ html: string; toc: TocItem[] }> {
  const titles = parseWikilinks(content).map((link) => link.title);
  const resolved = await resolveWikilinks(viewer, titles);
  return renderMarkdown(content, resolved);
}
