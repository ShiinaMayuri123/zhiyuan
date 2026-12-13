export type MarkdownChunk = {
  chunkIndex: number;
  headingPath: string;
  content: string;
};

const TARGET = 500;
const MAX = 600;
const OVERLAP = 50;
const MAX_CHUNKS = 200;

type Section = { headingPath: string; body: string };

function sectionsOf(markdown: string): Section[] {
  const sections: Section[] = [];
  let heading = "";
  let buffer: string[] = [];
  const flush = () => {
    const body = buffer.join("\n").trim();
    buffer = [];
    if (body) sections.push({ headingPath: heading, body });
  };
  for (const line of markdown.split("\n")) {
    const match = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (match?.[2]) {
      flush();
      heading = match[2].trim().slice(0, 255);
      continue;
    }
    buffer.push(line);
  }
  flush();
  return sections;
}

function withHeading(headingPath: string, body: string): string {
  if (!headingPath) return body;
  if (body.startsWith(headingPath)) return body;
  return `${headingPath}\n${body}`;
}

function windows(section: Section): string[] {
  const text = section.body;
  if (text.length <= MAX) return [withHeading(section.headingPath, text)];
  const pieces: string[] = [];
  let start = 0;
  while (start < text.length && pieces.length < MAX_CHUNKS) {
    let end = Math.min(text.length, start + TARGET);
    if (end < text.length) {
      const slice = text.slice(start, end);
      const breakAt = Math.max(slice.lastIndexOf("\n"), slice.lastIndexOf("。"), slice.lastIndexOf(" "));
      if (breakAt >= Math.floor(TARGET * 0.6)) end = start + breakAt + 1;
    }
    const piece = text.slice(start, end).trim();
    if (piece) pieces.push(withHeading(section.headingPath, piece));
    if (end >= text.length) break;
    const next = end - OVERLAP;
    start = next > start ? next : start + 1;
  }
  return pieces;
}

export function chunkMarkdown(markdown: string): MarkdownChunk[] {
  const chunks: MarkdownChunk[] = [];
  for (const section of sectionsOf(markdown)) {
    for (const content of windows(section)) {
      if (chunks.length >= MAX_CHUNKS) return chunks;
      chunks.push({
        chunkIndex: chunks.length,
        headingPath: section.headingPath,
        content,
      });
    }
  }
  return chunks;
}
