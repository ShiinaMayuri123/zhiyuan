import "server-only";
import { formatLlmsFull, formatLlmsIndex, formatRawNote, publicSummary, type LlmsNote } from "@/lib/llms-format";
import type { Viewer } from "./auth/viewer";
import { getEnv } from "./env";
import { cachedPublicText } from "./public-text-cache";
import { getNoteBySlug, listPublishedCorpus } from "./repositories/notes";

const missing = "\u0000missing";
const visitor: Viewer = { role: "visitor" };

export async function llmsIndex(origin: string): Promise<string> {
  return cachedPublicText(`llms:${origin}`, async () => {
    const env = getEnv();
    const notes = await loadCorpus();
    return formatLlmsIndex({
      siteTitle: env.SITE_TITLE,
      siteDescription: env.SITE_DESCRIPTION,
      origin,
      notes,
    });
  });
}

export async function llmsFull(origin: string): Promise<string> {
  return cachedPublicText(`llms-full:${origin}`, async () => {
    const env = getEnv();
    const notes = await loadCorpus();
    return formatLlmsFull({
      siteTitle: env.SITE_TITLE,
      siteDescription: env.SITE_DESCRIPTION,
      notes,
    });
  });
}

export async function rawMarkdown(slug: string): Promise<string | null> {
  const body = await cachedPublicText(`raw:${slug}`, async () => {
    const note = await getNoteBySlug(visitor, slug);
    if (!note || note.status !== "published") return missing;
    return formatRawNote(note);
  });
  return body === missing ? null : body;
}

export function publicOrigin(request: Request): string {
  const fallback = new URL(request.url);
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    fallback.protocol.replace(":", "");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    fallback.host;
  if (!proto || !host) return fallback.origin;
  return `${proto}://${host}`;
}

export function markdownResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": status === 200 ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8",
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
    },
  });
}

async function loadCorpus(): Promise<LlmsNote[]> {
  const rows = await listPublishedCorpus(visitor);
  const publishedTitles = new Set(rows.map((row) => row.title));
  return rows.map((row) => ({
    title: row.title,
    slug: row.slug,
    content: row.content,
    excerpt: publicSummary(row.content, publishedTitles),
    domainId: row.domainId,
    domainName: row.domainName,
    domainSort: row.domainSort,
  }));
}
