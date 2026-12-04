import { parseWikilinkLabel } from "./wikilink";
import { excerptOf } from "./excerpt";

export type LlmsNote = {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  domainId: string | null;
  domainName: string | null;
  domainSort: number | null;
};

export function publicSummary(content: string, publishedTitles: ReadonlySet<string>): string {
  const visible = content.replace(/\[\[([^\[\]\n]+?)\]\]/g, (match, inner: string) => {
    const label = parseWikilinkLabel(inner);
    if (!label) return match;
    if (!publishedTitles.has(label.title)) return "";
    return label.display;
  });
  return excerptOf(visible);
}

export function formatRawNote(note: { title: string; excerpt: string; content: string }): string {
  return [
    "---",
    `title: ${yamlString(note.title)}`,
    `summary: ${yamlString(note.excerpt)}`,
    "---",
    "",
    note.content.replace(/\s+$/u, ""),
    "",
  ].join("\n");
}

export function formatLlmsIndex(input: {
  siteTitle: string;
  siteDescription: string;
  origin: string;
  notes: LlmsNote[];
}): string {
  const lines = [`# ${input.siteTitle}`, "", `> ${oneLine(input.siteDescription)}`, ""];
  const groups = groupNotes(input.notes);
  if (groups.length === 0) {
    lines.push("还没有公开的文章。", "");
    return lines.join("\n");
  }
  for (const group of groups) {
    lines.push(`## ${group.name}`, "");
    for (const note of group.notes) {
      const href = `${input.origin}/raw/${encodeURIComponent(note.slug)}.md`;
      const label = note.title.replace(/[[\]]/g, "");
      const summary = oneLine(note.excerpt) || "暂无摘要";
      lines.push(`- [${label}](${href}): ${summary}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function formatLlmsFull(input: {
  siteTitle: string;
  siteDescription: string;
  notes: LlmsNote[];
}): string {
  const parts = [`# ${input.siteTitle}`, "", `> ${oneLine(input.siteDescription)}`, ""];
  const notes = [...input.notes].sort((a, b) => a.title.localeCompare(b.title, "zh"));
  if (notes.length === 0) {
    parts.push("还没有公开的文章。", "");
    return parts.join("\n");
  }
  for (const note of notes) {
    parts.push(formatRawNote(note).trimEnd(), "", "---", "");
  }
  return parts.join("\n");
}

function groupNotes(notes: LlmsNote[]): Array<{ name: string; notes: LlmsNote[] }> {
  const groups = new Map<string, { name: string; sort: number; notes: LlmsNote[] }>();
  for (const note of notes) {
    const key = note.domainId ?? "none";
    const existing = groups.get(key);
    if (existing) {
      existing.notes.push(note);
      continue;
    }
    groups.set(key, {
      name: note.domainName ?? "未归类",
      sort: note.domainId ? (note.domainSort ?? 0) : Number.MAX_SAFE_INTEGER,
      notes: [note],
    });
  }
  return [...groups.values()]
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "zh"))
    .map((group) => ({
      name: group.name,
      notes: group.notes.sort((a, b) => a.title.localeCompare(b.title, "zh")),
    }));
}

function yamlString(value: string): string {
  return JSON.stringify(oneLine(value));
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
